function errorHandler(err, req, res, next) {
  const origin = req.headers.origin || 'https://fundlelo.com';
  res.header('Access-Control-Allow-Origin', origin);
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie');
  res.header('Vary', 'Origin');

  if (err.code === 'ER_USER_LIMIT_REACHED') {
    console.warn('⚠️ MySQL database connection limit reached.');
    return res.status(503).json({
      success: false,
      code: 'DB_CONNECTION_LIMIT',
      message: 'Database connection limit reached on hosting server. Please retry in a moment.',
    });
  }

  console.error('❌ Server Error:', err.message || err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal Server Error',
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
}

module.exports = errorHandler;
