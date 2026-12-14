const express = require('express');
const router = express.Router();
const customerInfoController = require('../controllers/customerInfoController');

// List customers with search/pagination
router.get('/', customerInfoController.getCustomerList);

// Domain age lookup standalone utility
router.get('/domain-lookup', customerInfoController.lookupDomain);

// Detailed customer profile & email intelligence by ID/lead_number/loan_id
router.get('/:id', customerInfoController.getCustomerDetails);

module.exports = router;

