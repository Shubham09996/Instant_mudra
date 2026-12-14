"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchCibilReport = exports.fetchUanDetails = exports.fetchPanDetails = void 0;
const axios_1 = __importDefault(require("axios"));

const BIFROST_BASE_URL = process.env.BIFROST_BASE_URL || 'https://api.bifrost.org.in';

async function fetchPanDetails(panNumber, token) {
    try {
        const response = await axios_1.default.post(
            `${BIFROST_BASE_URL}/api/v1/pan/verify`,
            { panNumber },
            {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                timeout: 15000
            }
        );
        return response.data;
    } catch (err) {
        console.error('[bifrost] fetchPanDetails error:', err.response?.data || err.message);
        return {
            status: 'error',
            data: { errorMessage: err.response?.data?.message || err.message || 'PAN verification failed' }
        };
    }
}
exports.fetchPanDetails = fetchPanDetails;

async function fetchUanDetails(mobileNumber, token) {
    try {
        const response = await axios_1.default.post(
            `${BIFROST_BASE_URL}/api/v1/uan/lookup`,
            { mobileNumber },
            {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                timeout: 15000
            }
        );
        return response.data;
    } catch (err) {
        console.error('[bifrost] fetchUanDetails error:', err.response?.data || err.message);
        return {
            status: 'error',
            error: true,
            data: { message: err.response?.data?.message || err.message || 'UAN lookup failed' }
        };
    }
}
exports.fetchUanDetails = fetchUanDetails;

async function fetchCibilReport(panNumber, mobileNumber, fullName, token) {
    try {
        const response = await axios_1.default.post(
            `${BIFROST_BASE_URL}/api/v1/cibil/report`,
            { panNumber, mobileNumber, fullName },
            {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                timeout: 20000
            }
        );
        return response.data;
    } catch (err) {
        console.error('[bifrost] fetchCibilReport error:', err.response?.data || err.message);
        return {
            status: 'error',
            data: { errorMessage: err.response?.data?.message || err.message || 'CIBIL report fetch failed' }
        };
    }
}
exports.fetchCibilReport = fetchCibilReport;
