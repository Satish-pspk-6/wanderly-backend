const Trip = require('../models/Trip');
const { generateItinerary, regenerateDay, suggestActivity } = require('../services/aiService');
const { asyncHandler } = require('../middleware/errorHandler');

// GET /api/trips - Get all trips for authenticated user
const getTrips = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, status, isFavorite } = req.query;

  const filter = { user: req.user._id };
  if (status) filter.status = status;
  if (isFavorite === 'true') filter.isFavorite = true;

  const trips = await Trip.find(filter)
    .select('-itinerary -travelInsights -generationHistory')
    .sort({ updatedAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  const total = await Trip.countDocuments(filter);

  res.json({
    trips,
    pagination: {
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit),
    },
  });
});

// GET /api/trips/:id
const getTrip = asyncHandler(async (req, res) => {
  const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
  if (!trip) return res.status(404).json({ error: 'Trip not found.' });
  res.json({ trip });
});

// POST /api/trips
const createTrip = asyncHandler(async (req, res) => {
  const { destination, numberOfDays, budgetType, interests, startDate, title } = req.body;

  if (!destination || !destination.trim()) {
    return res.status(400).json({ error: 'Destination is required' });
  }

  const trip = await Trip.create({
    user: req.user._id,
    destination: destination.trim(),
    numberOfDays: parseInt(numberOfDays) || 5,
    budgetType: budgetType || 'medium',
    interests: interests || [],
    startDate: startDate || null,
    title: title || `${destination.trim()} - ${numberOfDays} Day Trip`,
    status: 'draft',
  });

  res.status(201).json({ trip });
});

// POST /api/trips/generate - Create AND generate itinerary
const generateTrip = asyncHandler(async (req, res) => {
  const { destination, numberOfDays, budgetType, interests, startDate } = req.body;

  // Basic validation
  if (!destination || !destination.trim()) {
    return res.status(400).json({ error: 'Destination is required' });
  }

  const days = parseInt(numberOfDays) || 5;
  const budget = budgetType || 'medium';
  const interestsList = Array.isArray(interests) ? interests : [];

  console.log('Generating trip for:', { destination, days, budget, interestsList });

  // Generate from AI
  const aiResult = await generateItinerary({
    destination: destination.trim(),
    numberOfDays: days,
    budgetType: budget,
    interests: interestsList,
  });

  const trip = await Trip.create({
    user: req.user._id,
    destination: destination.trim(),
    numberOfDays: days,
    budgetType: budget,
    interests: interestsList,
    startDate: startDate || null,
    title: aiResult.title || `${destination.trim()} - ${days} Day Trip`,
    itinerary: aiResult.itinerary || [],
    budget: aiResult.budget || {},
    hotels: aiResult.hotels || [],
    travelInsights: aiResult.travelInsights || {},
    status: 'generated',
    generationHistory: [{ action: 'initial_generation', timestamp: new Date() }],
  });

  res.status(201).json({ trip, message: 'Itinerary generated successfully!' });
});

// PUT /api/trips/:id
const updateTrip = asyncHandler(async (req, res) => {
  const { title, startDate, isFavorite, tags } = req.body;

  const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
  if (!trip) return res.status(404).json({ error: 'Trip not found.' });

  if (title !== undefined) trip.title = title;
  if (startDate !== undefined) trip.startDate = startDate;
  if (isFavorite !== undefined) trip.isFavorite = isFavorite;
  if (tags !== undefined) trip.tags = tags;

  await trip.save();
  res.json({ trip, message: 'Trip updated.' });
});

// DELETE /api/trips/:id
const deleteTrip = asyncHandler(async (req, res) => {
  const trip = await Trip.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!trip) return res.status(404).json({ error: 'Trip not found.' });
  res.json({ message: 'Trip deleted successfully.' });
});

// POST /api/trips/:id/regenerate-day
const regenerateDayHandler = asyncHandler(async (req, res) => {
  const { dayNumber, instructions } = req.body;

  const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
  if (!trip) return res.status(404).json({ error: 'Trip not found.' });

  const existingDay = trip.itinerary.find((d) => d.dayNumber === parseInt(dayNumber));

  const newDay = await regenerateDay({
    destination: trip.destination,
    dayNumber: parseInt(dayNumber),
    numberOfDays: trip.numberOfDays,
    budgetType: trip.budgetType,
    interests: trip.interests,
    customInstructions: instructions,
    existingDay,
  });

  const dayIndex = trip.itinerary.findIndex((d) => d.dayNumber === parseInt(dayNumber));
  if (dayIndex !== -1) {
    trip.itinerary[dayIndex] = newDay;
  } else {
    trip.itinerary.push(newDay);
    trip.itinerary.sort((a, b) => a.dayNumber - b.dayNumber);
  }

  trip.status = 'modified';
  trip.generationHistory.push({ action: 'regenerate_day', dayNumber, timestamp: new Date() });
  await trip.save();

  res.json({ trip, message: `Day ${dayNumber} regenerated!` });
});

// POST /api/trips/:id/days/:dayNumber/activities
const addActivity = asyncHandler(async (req, res) => {
  const { dayNumber } = req.params;
  const { title, description, time, location, duration, cost, category, tips, useAI, userRequest } = req.body;

  const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
  if (!trip) return res.status(404).json({ error: 'Trip not found.' });

  const day = trip.itinerary.find((d) => d.dayNumber === parseInt(dayNumber));
  if (!day) return res.status(404).json({ error: `Day ${dayNumber} not found.` });

  let activity;

  if (useAI && userRequest) {
    activity = await suggestActivity({
      destination: trip.destination,
      dayNumber: parseInt(dayNumber),
      dayTheme: day.theme,
      budgetType: trip.budgetType,
      interests: trip.interests,
      userRequest,
    });
  } else {
    if (!title) return res.status(400).json({ error: 'Activity title is required.' });
    activity = {
      id: `act_${dayNumber}_${Date.now()}`,
      title,
      description: description || '',
      time: time || '',
      location: location || '',
      duration: duration || '',
      cost: cost || '',
      category: category || 'other',
      tips: tips || '',
    };
  }

  day.activities.push(activity);
  trip.status = 'modified';
  await trip.save();

  res.status(201).json({ activity, trip, message: 'Activity added!' });
});

// DELETE /api/trips/:id/days/:dayNumber/activities/:activityId
const removeActivity = asyncHandler(async (req, res) => {
  const { dayNumber, activityId } = req.params;

  const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
  if (!trip) return res.status(404).json({ error: 'Trip not found.' });

  const day = trip.itinerary.find((d) => d.dayNumber === parseInt(dayNumber));
  if (!day) return res.status(404).json({ error: `Day ${dayNumber} not found.` });

  const activityIndex = day.activities.findIndex((a) => a.id === activityId);
  if (activityIndex === -1) return res.status(404).json({ error: 'Activity not found.' });

  day.activities.splice(activityIndex, 1);
  trip.status = 'modified';
  await trip.save();

  res.json({ trip, message: 'Activity removed.' });
});

// PUT /api/trips/:id/days/:dayNumber/activities/:activityId
const updateActivity = asyncHandler(async (req, res) => {
  const { dayNumber, activityId } = req.params;

  const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
  if (!trip) return res.status(404).json({ error: 'Trip not found.' });

  const day = trip.itinerary.find((d) => d.dayNumber === parseInt(dayNumber));
  if (!day) return res.status(404).json({ error: `Day ${dayNumber} not found.` });

  const activity = day.activities.find((a) => a.id === activityId);
  if (!activity) return res.status(404).json({ error: 'Activity not found.' });

  const allowedFields = ['title', 'description', 'time', 'location', 'duration', 'cost', 'category', 'tips'];
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) activity[field] = req.body[field];
  });

  trip.status = 'modified';
  await trip.save();

  res.json({ trip, message: 'Activity updated.' });
});

// GET /api/trips/stats
const getStats = asyncHandler(async (req, res) => {
  const [total, generated, favorites, destinations] = await Promise.all([
    Trip.countDocuments({ user: req.user._id }),
    Trip.countDocuments({ user: req.user._id, status: { $in: ['generated', 'modified'] } }),
    Trip.countDocuments({ user: req.user._id, isFavorite: true }),
    Trip.distinct('destination', { user: req.user._id }),
  ]);

  res.json({
    stats: {
      totalTrips: total,
      generatedTrips: generated,
      favoriteTrips: favorites,
      uniqueDestinations: destinations.length,
      destinations: destinations.slice(0, 5),
    },
  });
});

module.exports = {
  getTrips,
  getTrip,
  createTrip,
  generateTrip,
  updateTrip,
  deleteTrip,
  regenerateDayHandler,
  addActivity,
  removeActivity,
  updateActivity,
  getStats,
};
