"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DsaModel = void 0;
const db_1 = __importDefault(require("../../config/db"));

class DsaModel {
    static async findByMobile(mobile) {
        return null;
    }

    static async findByEmail(email) {
        return null;
    }

    static async findById(id) {
        return null;
    }

    static async createDsa(data) {
        const referralCode = `DSA-${Math.floor(1000 + Math.random() * 9000)}`;
        return { id: 1, referralCode };
    }

    static async updateStatus(id, status, adminId, adminNotes) {
        return true;
    }

    static async getAllDsas(statusFilter) {
        return [];
    }
}

exports.DsaModel = DsaModel;
