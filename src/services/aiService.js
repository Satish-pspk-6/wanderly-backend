const { GoogleGenAI } = require('@google/genai');

const getAI = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set in environment variables');
  return new GoogleGenAI({ apiKey });
};

const BUDGET_DESCRIPTIONS = {
  low: 'budget traveler (hostels, street food, public transport, under $80/day)',
  medium: 'mid-range traveler (3-star hotels, local restaurants, $100-200/day)',
  high: 'luxury traveler (5-star hotels, fine dining, private transport, $300+/day)',
};

const parseJSON = (text) => {
  let cleaned = text
    .replace(/^```json\s*/m, '')
    .replace(/^```\s*/m, '')
    .replace(/\s*```$/m, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end !== -1) {
      try {
        return JSON.parse(cleaned.substring(start, end + 1));
      } catch {
        throw new Error('AI returned invalid JSON. Please try again.');
      }
    }
    throw new Error('AI returned invalid response. Please try again.');
  }
};

const generateItinerary = async ({ destination, numberOfDays, budgetType, interests }) => {
  const ai = getAI();
  const interestText = interests.length > 0 ? interests.join(', ') : 'general sightseeing';

  const prompt = `You are an expert travel planner. Create a ${numberOfDays}-day itinerary for ${destination}.
Budget: ${BUDGET_DESCRIPTIONS[budgetType] || BUDGET_DESCRIPTIONS.medium}
Interests: ${interestText}

Respond with ONLY raw JSON. No markdown. No code blocks. Start with { end with }.

{
  "title": "${numberOfDays}-Day ${destination} Trip",
  "itinerary": [
    {
      "dayNumber": 1,
      "title": "Day Title",
      "theme": "Day theme",
      "activities": [
        {
          "id": "act_1_1",
          "time": "9:00 AM",
          "title": "Activity name",
          "description": "Detailed description",
          "location": "Specific place, ${destination}",
          "duration": "2 hours",
          "cost": "$10",
          "category": "culture",
          "tips": "Useful tip"
        }
      ],
      "notes": "Day notes"
    }
  ],
  "budget": {
    "flights": 500,
    "accommodation": 400,
    "food": 200,
    "activities": 150,
    "transport": 100,
    "miscellaneous": 50,
    "total": 1400,
    "currency": "USD",
    "notes": "Budget tips"
  },
  "hotels": [
    {
      "name": "Budget Hotel Name",
      "category": "budget",
      "pricePerNight": "$40/night",
      "rating": 3,
      "location": "${destination}",
      "highlights": ["Free WiFi", "Clean rooms", "Good location"],
      "bookingTip": "Book early"
    },
    {
      "name": "Mid Range Hotel Name",
      "category": "mid-range",
      "pricePerNight": "$120/night",
      "rating": 4,
      "location": "${destination}",
      "highlights": ["Breakfast included", "Pool", "Great views"],
      "bookingTip": "Weekend deals available"
    },
    {
      "name": "Luxury Hotel Name",
      "category": "luxury",
      "pricePerNight": "$350/night",
      "rating": 5,
      "location": "${destination}",
      "highlights": ["Spa", "Fine dining", "Concierge"],
      "bookingTip": "Book directly for best perks"
    }
  ],
  "travelInsights": {
    "bestTimeToVisit": "Best season info for ${destination}",
    "localTips": ["Tip 1", "Tip 2", "Tip 3", "Tip 4", "Tip 5"],
    "weatherInfo": "Typical weather in ${destination}",
    "safetyTips": ["Safety tip 1", "Safety tip 2", "Safety tip 3"],
    "packingList": {
      "essentials": ["Sunscreen", "Comfortable shoes", "Day bag", "Water bottle", "Umbrella"],
      "clothing": ["Light layers", "Rain jacket", "Casual outfit", "Walking shoes"],
      "electronics": ["Phone charger", "Power bank", "Universal adapter"],
      "documents": ["Passport", "Travel insurance", "Hotel bookings", "Emergency contacts"]
    },
    "emergencyContacts": "Emergency: 112. Tourist helpline available in ${destination}."
  }
}

RULES:
- Generate exactly ${numberOfDays} days
- Each day must have 4-5 activities  
- Use REAL places in ${destination}
- category must be one of: food, culture, adventure, shopping, transport, entertainment, nature, other`;

  console.log(`[AI] Generating ${numberOfDays}-day itinerary for ${destination}...`);

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: prompt,
  });

  const text = response.text;
  console.log('[AI] Response received, parsing...');
  const parsed = parseJSON(text);
  console.log('[AI] Success! Generated', parsed.itinerary?.length, 'days');
  return parsed;
};

const regenerateDay = async ({ destination, dayNumber, budgetType, customInstructions }) => {
  const ai = getAI();

  const prompt = `Create Day ${dayNumber} plan for ${destination}.
Instructions: ${customInstructions || 'Fresh and interesting'}
Budget: ${BUDGET_DESCRIPTIONS[budgetType] || BUDGET_DESCRIPTIONS.medium}

Respond with ONLY raw JSON:
{
  "dayNumber": ${dayNumber},
  "title": "Day title",
  "theme": "Theme",
  "activities": [
    {
      "id": "act_${dayNumber}_1",
      "time": "9:00 AM",
      "title": "Activity",
      "description": "Description",
      "location": "Location in ${destination}",
      "duration": "2 hours",
      "cost": "$15",
      "category": "culture",
      "tips": "Tip"
    }
  ],
  "notes": "Day summary"
}
Generate 4-5 activities for ${destination}.`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: prompt,
  });
  return parseJSON(response.text);
};

const suggestActivity = async ({ destination, dayNumber, budgetType, userRequest }) => {
  const ai = getAI();

  const prompt = `Suggest one activity in ${destination}. Request: ${userRequest}
Respond with ONLY raw JSON:
{
  "id": "act_${dayNumber}_new",
  "time": "2:00 PM",
  "title": "Activity",
  "description": "Description",
  "location": "Location in ${destination}",
  "duration": "2 hours",
  "cost": "$20",
  "category": "culture",
  "tips": "Tip"
}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: prompt,
  });
  return parseJSON(response.text);
};

module.exports = { generateItinerary, regenerateDay, suggestActivity };
