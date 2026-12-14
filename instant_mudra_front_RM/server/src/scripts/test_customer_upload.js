"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));

async function testUpload() {
    const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
    const docName = 'Aadhaar Card';
    const fileContent = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    
    const part1 = `--${boundary}\r\nContent-Disposition: form-data; name="docName"\r\n\r\n${docName}\r\n`;
    const part2 = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="aadhaar.png"\r\nContent-Type: image/png\r\n\r\n`;
    const part3 = `\r\n--${boundary}--\r\n`;

    const body = Buffer.concat([
        Buffer.from(part1, 'utf8'),
        Buffer.from(part2, 'utf8'),
        fileContent,
        Buffer.from(part3, 'utf8')
    ]);

    const req = http_1.default.request({
        hostname: 'localhost',
        port: 5000,
        path: '/api/public/customer-upload/gp-lead-9494/share-1787835084598/upload',
        method: 'POST',
        headers: {
            'Content-Type': `multipart/form-data; boundary=${boundary}`,
            'Content-Length': body.length
        }
    }, (res) => {
        let resp = '';
        res.on('data', chunk => resp += chunk);
        res.on('end', () => {
            console.log('HTTP Status:', res.statusCode);
            console.log('Response:', JSON.parse(resp));
            process.exit(0);
        });
    });

    req.on('error', (e) => {
        console.error('Request error:', e.message);
        process.exit(1);
    });

    req.write(body);
    req.end();
}

testUpload();
