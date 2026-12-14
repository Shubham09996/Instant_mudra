"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDsaDetailsAdmin = exports.updateDsaStatusAdmin = exports.listDsasAdmin = void 0;
const DsaModel_1 = require("../../user/models/DsaModel");
const listDsasAdmin = async (req, res) => {
    try {
        const dsas = await DsaModel_1.DsaModel.getAllDsas();
        res.status(200).json({ status: 'success', count: dsas.length, data: dsas });
    }
    catch (error) {
        res.status(500).json({ status: 'error', message: 'Failed to list DSAs' });
    }
};
exports.listDsasAdmin = listDsasAdmin;
const updateDsaStatusAdmin = async (req, res) => {
    res.status(200).json({ status: 'success', message: 'DSA status updated' });
};
exports.updateDsaStatusAdmin = updateDsaStatusAdmin;
const getDsaDetailsAdmin = async (req, res) => {
    res.status(200).json({ status: 'success', data: { partner: null, referredLeads: [] } });
};
exports.getDsaDetailsAdmin = getDsaDetailsAdmin;
