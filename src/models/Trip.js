const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  id: { type: String, required: true },
  time: { type: String, default: '' },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  location: { type: String, default: '' },
  duration: { type: String, default: '' },
  cost: { type: String, default: '' },
  category: {
    type: String,
    enum: ['food', 'culture', 'adventure', 'shopping', 'transport', 'accommodation', 'entertainment', 'nature', 'other'],
    default: 'other',
  },
  tips: { type: String, default: '' },
});

const daySchema = new mongoose.Schema({
  dayNumber: { type: Number, required: true },
  title: { type: String, required: true },
  theme: { type: String, default: '' },
  activities: [activitySchema],
  notes: { type: String, default: '' },
});

const budgetSchema = new mongoose.Schema({
  flights: { type: Number, default: 0 },
  accommodation: { type: Number, default: 0 },
  food: { type: Number, default: 0 },
  activities: { type: Number, default: 0 },
  transport: { type: Number, default: 0 },
  miscellaneous: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  currency: { type: String, default: 'USD' },
  notes: { type: String, default: '' },
});

const hotelSchema = new mongoose.Schema({
  name: { type: String, required: true },
  category: { type: String, enum: ['budget', 'mid-range', 'luxury'], default: 'mid-range' },
  pricePerNight: { type: String, default: '' },
  rating: { type: Number, min: 1, max: 5, default: 4 },
  location: { type: String, default: '' },
  highlights: [String],
  bookingTip: { type: String, default: '' },
});

const tripSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    destination: {
      type: String,
      required: [true, 'Destination is required'],
      trim: true,
    },
    numberOfDays: {
      type: Number,
      required: [true, 'Number of days is required'],
      min: [1, 'Trip must be at least 1 day'],
      max: [30, 'Trip cannot exceed 30 days'],
    },
    budgetType: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: [true, 'Budget type is required'],
    },
    interests: {
      type: [String],
      enum: ['food', 'culture', 'adventure', 'shopping', 'nature', 'nightlife', 'history', 'art', 'sports', 'wellness'],
      default: [],
    },
    startDate: { type: Date, default: null },
    itinerary: [daySchema],
    budget: budgetSchema,
    hotels: [hotelSchema],
    status: {
      type: String,
      enum: ['draft', 'generated', 'modified'],
      default: 'draft',
    },
    // Creative feature: AI Travel Insights & Smart Packing List
    travelInsights: {
      bestTimeToVisit: { type: String, default: '' },
      localTips: [String],
      weatherInfo: { type: String, default: '' },
      safetyTips: [String],
      packingList: {
        essentials: [String],
        clothing: [String],
        electronics: [String],
        documents: [String],
      },
      emergencyContacts: { type: String, default: '' },
    },
    isFavorite: { type: Boolean, default: false },
    tags: [String],
    generationHistory: [
      {
        timestamp: { type: Date, default: Date.now },
        action: String,
        dayNumber: Number,
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Ensure users can only access their own trips
tripSchema.index({ user: 1, createdAt: -1 });

// Auto-generate title if not provided
tripSchema.pre('save', function (next) {
  if (!this.title) {
    this.title = `${this.destination} - ${this.numberOfDays} Day Trip`;
  }
  next();
});

module.exports = mongoose.model('Trip', tripSchema);
