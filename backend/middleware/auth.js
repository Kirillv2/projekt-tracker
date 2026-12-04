const jwt = require('jsonwebtoken');

// Prüft den Token und setzt req.user = { id, email, name }
function requireAuth(req, res, next) {
  const header = req.headers.authorization; // "Bearer abc123..."

  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Nicht eingeloggt' });
  }

  try {
    const token = header.split(' ')[1];
    const data = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: data.id, email: data.email, name: data.name };
    next(); // weiter zur eigentlichen Route
  } catch (err) {
    return res.status(401).json({ error: 'Token ungültig oder abgelaufen' });
  }
}

module.exports = requireAuth;