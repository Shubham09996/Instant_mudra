// Helper script to release port before starting development server
const { execSync } = require('child_process');
const port = process.env.PORT || 5000;

try {
  if (process.platform === 'win32') {
    const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] });
    const lines = output.trim().split('\n');
    for (const line of lines) {
      if (line.includes('LISTENING')) {
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && pid !== '0' && pid !== String(process.pid)) {
          try {
            execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
            console.log(`[kill_port] Released port ${port} from PID ${pid}`);
          } catch (e) {}
        }
      }
    }
  } else {
    try {
      execSync(`lsof -ti :${port} | xargs -r kill -9`, { stdio: 'ignore' });
      console.log(`[kill_port] Released port ${port}`);
    } catch (e) {}
  }
} catch (err) {
  // Port is not occupied or command not found - safely ignore
}
process.exit(0);
