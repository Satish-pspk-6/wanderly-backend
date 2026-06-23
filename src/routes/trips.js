const express = require('express');
const {
  getTrips, getTrip, createTrip, generateTrip, updateTrip,
  deleteTrip, regenerateDayHandler, addActivity, removeActivity,
  updateActivity, getStats,
} = require('../controllers/tripController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/stats', getStats);
router.get('/', getTrips);
router.post('/', createTrip);
router.post('/generate', generateTrip);
router.get('/:id', getTrip);
router.put('/:id', updateTrip);
router.delete('/:id', deleteTrip);
router.post('/:id/regenerate-day', regenerateDayHandler);
router.post('/:id/days/:dayNumber/activities', addActivity);
router.put('/:id/days/:dayNumber/activities/:activityId', updateActivity);
router.delete('/:id/days/:dayNumber/activities/:activityId', removeActivity);

module.exports = router;
