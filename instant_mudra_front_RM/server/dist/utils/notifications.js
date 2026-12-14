"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPanelNotification = void 0;
const db_1 = __importDefault(require("../config/db"));
/**
 * Creates a notification for a specific panel or user
 *
 * @param targetRole The role this notification is meant for (e.g., 'telecaller', 'fcu', 'credit')
 * @param title The title of the notification
 * @param message The detailed message/body of the notification
 * @param targetUserId Optional user ID if the notification is for a specific person (e.g., specific telecaller assigned to a lead)
 * @param category Category of the notification (e.g., 'Lead', 'Approvals', 'System', 'Documents')
 * @param priority Priority ('High', 'Normal', 'Low')
 * @param referenceId An optional reference ID, e.g., the lead ID or application ID
 */
const createPanelNotification = async (targetRole, title, message, targetUserId = null, category = 'System', priority = 'Normal', referenceId = null) => {
    try {
        const query = `
      INSERT INTO panel_notifications 
        (target_role, target_user_id, title, message, category, priority, reference_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
        const values = [
            targetRole,
            targetUserId,
            title,
            message,
            category,
            priority,
            referenceId
        ];
        await db_1.default.query(query, values);
    }
    catch (error) {
        console.error('Error creating panel notification:', error);
        // Don't throw to avoid breaking the main execution flow if notification fails
    }
};
exports.createPanelNotification = createPanelNotification;
