// ==============================================================================
// cPanel Passenger Application Entry Point
// ==============================================================================
const fs = require('fs');
const path = require('path');

// Universal loader: supports both nested ./account subfolder and direct root placement
const nestedApp = path.join(__dirname, 'account', 'app.js');
const nestedIndex = path.join(__dirname, 'account', 'index.js');

let app;
if (fs.existsSync(nestedApp) && path.resolve(nestedApp) !== path.resolve(__filename)) {
  app = require(nestedApp);
} else if (fs.existsSync(nestedIndex) && path.resolve(nestedIndex) !== path.resolve(path.join(__dirname, 'index.js'))) {
  app = require(nestedIndex);
} else {
  app = require('./index.js');
}

module.exports = app;
module.exports.default = app;
