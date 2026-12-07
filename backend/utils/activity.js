const pool = require('../db');

// E05-US02-FR01: Schreibt einen Aktivitätseintrag (mit Pool oder Transaktions-Client)
async function logActivity(db, taskId, userId, type, field = null, oldValue = null, newValue = null) {
    const executor = db || pool;
    await executor.query(
        `INSERT INTO activities (task_id, user_id, type, field, old_value, new_value)
     VALUES ($1, $2, $3, $4, $5, $6)`,
        [
            taskId,
            userId,
            type,
            field,
            oldValue === null || oldValue === undefined ? null : String(oldValue),
            newValue === null || newValue === undefined ? null : String(newValue),
        ]
    );
}

module.exports = { logActivity };