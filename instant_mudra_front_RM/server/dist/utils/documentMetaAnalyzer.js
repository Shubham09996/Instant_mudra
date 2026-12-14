"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeDocumentMetadata = analyzeDocumentMetadata;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
let sharp_1 = { default: null };
try {
    sharp_1.default = require("sharp");
}
catch (sharpErr) {
    console.warn('[Sharp] Note: sharp native module not loaded:', sharpErr.message);
}
const axios_1 = __importDefault(require("axios"));
const openai_1 = __importDefault(require("openai"));
// Comprehensive list of software keywords and signatures that indicate manual editing/tampering
const EDITING_AND_MANIPULATION_TOOLS = [
    // Adobe Suite
    'photoshop',
    'adobe photoshop',
    'adobe illustrator',
    'illustrator',
    'adobe lightroom',
    'lightroom',
    'adobe indesign',
    'indesign',
    'acrobat pro',
    'acrobat distiller',
    'adobe fireworks',
    // Mobile & AI Image Editors
    'canva',
    'picsart',
    'snapseed',
    'faceapp',
    'remini',
    'vsco',
    'airbrush',
    'b612',
    'youcam',
    'meitu',
    'inshot',
    'beautyplus',
    'facetune',
    'hypocam',
    'prisma',
    'photoleap',
    'photoroom',
    'touchretouch',
    'retouch',
    'epik',
    'snow',
    'vimage',
    'line camera',
    // Web, Online & Desktop Photo / Graphic Editors
    'gimp',
    'coreldraw',
    'paint.net',
    'paint net',
    'photopea',
    'pixlr',
    'fotor',
    'befunky',
    'pixelmator',
    'affinity photo',
    'affinity designer',
    'affinity',
    'krita',
    'inkscape',
    'sketch',
    'figma',
    'ms paint',
    'microsoft paint',
    'paint shop pro',
    'photoscape',
    'draw.io',
    'diagrams.net',
    'eraser.io',
    'excalidraw',
    'lucidchart',
    'miro',
    'polarr',
    'kapwing',
    'remove.bg',
    'removebg',
    'cutout.pro',
    'vanceai',
    'lunapic',
    'img2go',
    'online-image-editor',
    'online2pdf',
    'pdfcandy',
    'docupub',
    // Word Processors & Office Suites
    'word',
    'microsoft word',
    'microsoft® word',
    'winword',
    'powerpoint',
    'excel',
    'google docs',
    'google slides',
    'libreoffice',
    'openoffice',
    'wps office',
    // Online PDF / Image Manipulation Utilities
    'sejda',
    'pdfescape',
    'ilovepdf',
    'iloveimg',
    'smallpdf',
    'pdf24',
    'wondershare',
    'pdfelement',
    'nitro',
    'foxit phantom',
    'foxit',
    'imagemagick',
    'exiftool',
    'ezgif',
    'tinypng',
    'optipng',
    'pngcrush',
    'screenshot',
    'snipping',
    'lightshot',
    'flameshot',
    'sharex'
];
/**
 * Decode PDF string (handling UTF-16BE BOM like \xfe\xff or þÿ)
 */
function decodePdfString(raw) {
    if (!raw)
        return '';
    raw = raw.replace(/^[\(<]/, '').replace(/[\)>]$/, '').trim();
    if (raw.startsWith('\xfe\xff') || raw.startsWith('þÿ')) {
        const hexOrChars = raw.replace(/^(\xfe\xff|þÿ)/, '');
        let result = '';
        for (let i = 0; i < hexOrChars.length; i += 2) {
            const code = hexOrChars.charCodeAt(i) * 256 + (hexOrChars.charCodeAt(i + 1) || 0);
            result += String.fromCharCode(code);
        }
        return result.replace(/\0/g, '').trim();
    }
    return raw.replace(/\0/g, '').trim();
}
/**
 * Parse PDF date string: D:YYYYMMDDHHmmSS
 */
function parsePdfDate(raw) {
    if (!raw)
        return '';
    const match = raw.match(/D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?/);
    if (match) {
        const [_, y, m, d, h, min, s] = match;
        return `${y}-${m}-${d} ${h}:${min}:${s || '00'}`;
    }
    return raw.substring(0, 20);
}
/**
 * Extract printable ASCII strings from buffer
 */
function extractAsciiStrings(buf, minLen = 4) {
    let result = '';
    let cur = '';
    for (let i = 0; i < Math.min(buf.length, 250000); i++) {
        const b = buf[i];
        if (b >= 32 && b <= 126) {
            cur += String.fromCharCode(b);
        }
        else {
            if (cur.length >= minLen) {
                result += cur + ' ';
            }
            cur = '';
        }
    }
    if (cur.length >= minLen)
        result += cur;
    return result;
}
/**
 * Main Document & Image Forensic Metadata & Tamper Analyzer
 * Supports Buffer, Local File Path, or Remote Cloudinary/CDN URL
 */
async function analyzeDocumentMetadata(input, docType, fileName) {
    const defaultRes = {
        metaCreator: 'Standard Capture',
        metaProducer: 'Direct Camera / Scanner',
        metaCreationDate: '',
        metaModDate: '',
        metaSoftware: 'Original',
        isModifiedOrEdited: 0,
        tamperStatus: 'ORIGINAL',
        tamperAnalysis: 'Authentic / Original Document'
    };
    try {
        if (!input) {
            return defaultRes;
        }
        let fileBytes = null;
        let ext = '';
        let birthTime = '';
        let modTime = '';
        if (Buffer.isBuffer(input)) {
            fileBytes = input;
            ext = fileName ? path_1.default.extname(fileName).toLowerCase() : '';
            if (!ext) {
                if (fileBytes.length >= 4 && fileBytes.toString('utf-8', 0, 4) === '%PDF') {
                    ext = '.pdf';
                }
                else {
                    ext = '.jpg';
                }
            }
        }
        else if (typeof input === 'string') {
            if (input.startsWith('http://') || input.startsWith('https://')) {
                try {
                    const resp = await axios_1.default.get(input, { responseType: 'arraybuffer', timeout: 8000 });
                    fileBytes = Buffer.from(resp.data);
                    ext = path_1.default.extname(input.split('?')[0]).toLowerCase();
                    if (!ext && fileName)
                        ext = path_1.default.extname(fileName).toLowerCase();
                }
                catch {
                    return defaultRes;
                }
            }
            else if (input.startsWith('data:')) {
                const cleanBase64 = input.replace(/^data:.*?;base64,/, '');
                fileBytes = Buffer.from(cleanBase64, 'base64');
                ext = fileName ? path_1.default.extname(fileName).toLowerCase() : '.jpg';
            }
            else {
                // Local file path
                if (fs_1.default.existsSync(input)) {
                    const stat = fs_1.default.statSync(input);
                    fileBytes = fs_1.default.readFileSync(input);
                    ext = path_1.default.extname(input).toLowerCase();
                    birthTime = stat.birthtime ? stat.birthtime.toISOString().replace('T', ' ').substring(0, 19) : '';
                    modTime = stat.mtime ? stat.mtime.toISOString().replace('T', ' ').substring(0, 19) : '';
                }
                else {
                    return defaultRes;
                }
            }
        }
        if (!fileBytes || fileBytes.length === 0) {
            return defaultRes;
        }
        // 1. PDF Forensic Inspection
        if (ext === '.pdf' || (fileBytes.length >= 4 && fileBytes.toString('utf-8', 0, 4) === '%PDF')) {
            const rawString = fileBytes.toString('latin1');
            const creatorMatch = rawString.match(/\/Creator\s*(\([^\)]*\)|<[^>]*>)/);
            const producerMatch = rawString.match(/\/Producer\s*(\([^\)]*\)|<[^>]*>)/);
            const cDateMatch = rawString.match(/\/CreationDate\s*(\([^\)]*\)|<[^>]*>)/);
            const mDateMatch = rawString.match(/\/ModDate\s*(\([^\)]*\)|<[^>]*>)/);
            const authorMatch = rawString.match(/\/Author\s*(\([^\)]*\)|<[^>]*>)/);
            const titleMatch = rawString.match(/\/Title\s*(\([^\)]*\)|<[^>]*>)/);
            const creator = creatorMatch ? decodePdfString(creatorMatch[1]) : '';
            const producer = producerMatch ? decodePdfString(producerMatch[1]) : '';
            const author = authorMatch ? decodePdfString(authorMatch[1]) : '';
            const title = titleMatch ? decodePdfString(titleMatch[1]) : '';
            const cDate = cDateMatch ? parsePdfDate(cDateMatch[1]) : birthTime;
            const mDate = mDateMatch ? parsePdfDate(mDateMatch[1]) : modTime;
            const combinedMeta = `${creator} ${producer} ${author} ${title}`.toLowerCase();
            // Check for document editor / word processor tool
            let detectedEditor = '';
            for (const kw of EDITING_AND_MANIPULATION_TOOLS) {
                if (combinedMeta.includes(kw)) {
                    detectedEditor = kw;
                    break;
                }
            }
            // Check if dates differ significantly (> 15 minutes)
            let hasTimeGap = false;
            if (cDate && mDate && cDate !== mDate) {
                const cTime = new Date(cDate).getTime();
                const mTime = new Date(mDate).getTime();
                if (!isNaN(cTime) && !isNaN(mTime) && Math.abs(mTime - cTime) > 15 * 60 * 1000) {
                    hasTimeGap = true;
                }
            }
            // TAMPERING VERDICT LOGIC:
            if (detectedEditor) {
                const toolName = creator || producer || detectedEditor.toUpperCase();
                return {
                    metaCreator: creator || 'Manual Editor',
                    metaProducer: producer || toolName,
                    metaCreationDate: cDate,
                    metaModDate: mDate,
                    metaSoftware: toolName,
                    isModifiedOrEdited: 1,
                    tamperStatus: 'MODIFIED',
                    tamperAnalysis: `⚠️ Tampered / Edited Document: Created/edited using "${toolName}" instead of official portal.`
                };
            }
            if (hasTimeGap) {
                return {
                    metaCreator: creator || 'PDF Document',
                    metaProducer: producer || 'Print To PDF',
                    metaCreationDate: cDate,
                    metaModDate: mDate,
                    metaSoftware: producer || creator || 'Standard',
                    isModifiedOrEdited: 1,
                    tamperStatus: 'SUSPICIOUS',
                    tamperAnalysis: `⚠️ Modified after initial creation (Created: ${cDate}, Re-saved: ${mDate})`
                };
            }
            // Clean original file
            const cleanSoftware = producer || creator || 'Official System / PDF Engine';
            return {
                metaCreator: creator || 'Official System',
                metaProducer: producer || 'PDF Engine',
                metaCreationDate: cDate,
                metaModDate: mDate,
                metaSoftware: cleanSoftware,
                isModifiedOrEdited: 0,
                tamperStatus: 'ORIGINAL',
                tamperAnalysis: `Authentic original file (Generated via ${cleanSoftware})`
            };
        }
        // 2. Comprehensive Image Forensic Inspection (JPG, PNG, WEBP, TIFF, BMP, HEIC)
        try {
            if (!sharp_1.default) {
                return {
                    metaCreateDate: null,
                    metaModDate: null,
                    metaSoftware: null,
                    isModifiedOrEdited: 0,
                    tamperStatus: 'ORIGINAL',
                    tamperAnalysis: 'Image metadata analysis skipped (sharp module not active)'
                };
            }
            const meta = await (0, sharp_1.default)(fileBytes).metadata();
            // Extract forensic metadata chunks: EXIF, XMP, IPTC, and raw string headers
            let rawMetadataString = '';
            if (meta.xmp) {
                rawMetadataString += ' ' + meta.xmp.toString('utf-8');
            }
            if (meta.exif) {
                rawMetadataString += ' ' + extractAsciiStrings(meta.exif);
            }
            if (meta.iptc) {
                rawMetadataString += ' ' + extractAsciiStrings(meta.iptc);
            }
            // Also scan the first 150KB of raw image bytes for embedded markers
            rawMetadataString += ' ' + extractAsciiStrings(fileBytes.subarray(0, Math.min(fileBytes.length, 150000)));
            const lowerMetadata = rawMetadataString.toLowerCase();
            // Check for known image editing & manipulation tools
            let detectedEditor = '';
            for (const kw of EDITING_AND_MANIPULATION_TOOLS) {
                if (lowerMetadata.includes(kw)) {
                    detectedEditor = kw;
                    break;
                }
            }
            // Check XMP manipulation history markers
            const hasXmpHistory = lowerMetadata.includes('stevt:action="saved"') ||
                lowerMetadata.includes('stevt:action="edited"') ||
                lowerMetadata.includes('xmpmm:history') ||
                lowerMetadata.includes('photoshop:documentancestors');
            // Check camera Make / Model info
            let cameraDevice = '';
            const cameraMatches = lowerMetadata.match(/(samsung|apple|iphone|xiaomi|redmi|oneplus|google|pixel|oppo|vivo|realme|huawei|sony|canon|nikon|motorola|nokia)\s+([a-zA-Z0-9\s_-]{2,20})/i);
            if (cameraMatches) {
                cameraDevice = `${cameraMatches[1].toUpperCase()} ${cameraMatches[2].trim()}`;
            }
            const formattedCreated = birthTime || new Date().toISOString().replace('T', ' ').substring(0, 19);
            const formattedMod = modTime || formattedCreated;
            // Tampering verdict for images
            if (detectedEditor) {
                const prettyTool = detectedEditor.charAt(0).toUpperCase() + detectedEditor.slice(1);
                return {
                    metaCreator: `${meta.format?.toUpperCase() || 'Image'} Editor`,
                    metaProducer: prettyTool.toUpperCase(),
                    metaCreationDate: formattedCreated,
                    metaModDate: formattedMod,
                    metaSoftware: prettyTool.toUpperCase(),
                    isModifiedOrEdited: 1,
                    tamperStatus: 'MODIFIED',
                    tamperAnalysis: `⚠️ Image edited / modified using "${prettyTool.toUpperCase()}". Potential tampering detected.`
                };
            }
            if (hasXmpHistory) {
                return {
                    metaCreator: 'Re-saved Image',
                    metaProducer: 'Image Processing Tool',
                    metaCreationDate: formattedCreated,
                    metaModDate: formattedMod,
                    metaSoftware: 'Image Editing Tool',
                    isModifiedOrEdited: 1,
                    tamperStatus: 'SUSPICIOUS',
                    tamperAnalysis: `⚠️ Multiple save / edit history steps found in image metadata.`
                };
            }
            // AI Vision Forensics check for online editing, diagrams, altered text, and forged KYC documents
            let aiTamperCheck = null;
            if (process.env.OPENAI_API_KEY && fileBytes) {
                try {
                    aiTamperCheck = await checkDocumentWithAIVision(fileBytes, meta.format || 'png', docType, fileName);
                }
                catch (aiErr) {
                    console.warn('[DocMetaAnalyzer] AI tamper check warning:', aiErr);
                }
            }
            if (aiTamperCheck && aiTamperCheck.isTamperedOrInvalid) {
                const detectedSoftware = aiTamperCheck.softwareOrSource || 'Online Graphic Editor / AI';
                return {
                    metaCreator: 'Online Editor / Canvas Tool',
                    metaProducer: detectedSoftware,
                    metaCreationDate: formattedCreated,
                    metaModDate: formattedMod,
                    metaSoftware: detectedSoftware,
                    isModifiedOrEdited: 1,
                    tamperStatus: aiTamperCheck.tamperStatus || 'MODIFIED',
                    tamperAnalysis: `⚠️ Tampered / Invalid Document: ${aiTamperCheck.reason}`
                };
            }
            // Clean, authentic image capture
            const captureDevice = cameraDevice || `${meta.width || 0}x${meta.height || 0} ${meta.format?.toUpperCase()}`;
            return {
                metaCreator: `${meta.format?.toUpperCase() || 'RAW'} Capture`,
                metaProducer: cameraDevice ? `Camera: ${cameraDevice}` : (meta.density ? `Density ${meta.density} DPI` : 'Direct Device Camera'),
                metaCreationDate: formattedCreated,
                metaModDate: formattedMod,
                metaSoftware: cameraDevice ? `Camera Capture (${cameraDevice})` : 'Original Direct Capture',
                isModifiedOrEdited: 0,
                tamperStatus: 'ORIGINAL',
                tamperAnalysis: `Authentic original capture (${captureDevice})`
            };
        }
        catch (imgErr) {
            console.warn('[DocMetaAnalyzer] Image meta parse warning:', imgErr);
        }
        return defaultRes;
    }
    catch (err) {
        console.error('[DocMetaAnalyzer] Error:', err);
        return defaultRes;
    }
}
/**
 * AI Vision Forensic Inspector for Document & Image Tampering
 */
async function checkDocumentWithAIVision(fileBytes, format, docType, fileName) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey || fileBytes.length === 0)
        return null;
    try {
        const openai = new openai_1.default({ apiKey });
        const base64 = fileBytes.toString('base64');
        const mimeType = format === 'pdf' ? 'application/pdf' : (format === 'png' ? 'image/png' : (format === 'webp' ? 'image/webp' : 'image/jpeg'));
        if (mimeType.startsWith('image/')) {
            const completion = await openai.chat.completions.create({
                model: 'gpt-4o-mini',
                max_tokens: 350,
                temperature: 0.1,
                response_format: { type: 'json_object' },
                messages: [
                    {
                        role: 'system',
                        content: `You are an expert KYC document verification & digital forensics specialist for a regulated NBFC loan app.
Analyze the uploaded image/document against the claimed docType (e.g. Voter ID, PAN, Aadhaar, Bank Statement, Salary Slip, Driving License, Passport, Cheque).

Verify:
1. Document Legitimacy: Is this a genuine physical/digital government or financial document of the claimed type? If it is a digital diagram, web graphic, drawing, software architecture, screenshot, online editor creation, meme, or non-matching item, mark as TAMPERED/INVALID.
2. Digital Manipulation & Tampering: Does it exhibit font mismatch, altered numbers, edited names, digital overlays, blur patches around fields, or online editor artifacts (Canva, Photoshop, Figma, Photopea, Paint, etc.)?

Output JSON:
{
  "isTamperedOrInvalid": boolean,
  "tamperStatus": "MODIFIED" | "SUSPICIOUS" | "ORIGINAL",
  "detectedDocumentType": string,
  "softwareOrSource": string,
  "reason": string
}`
                    },
                    {
                        role: 'user',
                        content: [
                            {
                                type: 'text',
                                text: `Claimed Document Type: ${docType || 'Government ID / KYC Document'}\nFile Name: ${fileName || 'upload'}\nAnalyze this document for authenticity, tampering, or online graphic editing.`
                            },
                            {
                                type: 'image_url',
                                image_url: {
                                    url: `data:${mimeType};base64,${base64}`
                                }
                            }
                        ]
                    }
                ]
            });
            const content = completion.choices[0]?.message?.content;
            if (content) {
                const parsed = JSON.parse(content);
                if (parsed.isTamperedOrInvalid) {
                    return {
                        isTamperedOrInvalid: true,
                        tamperStatus: parsed.tamperStatus === 'SUSPICIOUS' ? 'SUSPICIOUS' : 'MODIFIED',
                        softwareOrSource: parsed.softwareOrSource || 'Online Graphic / Editor',
                        reason: parsed.reason || 'Digital alteration or non-matching document detected via AI forensics.'
                    };
                }
            }
        }
        return null;
    }
    catch (err) {
        console.warn('[DocMetaAnalyzer] AI Vision check error:', err);
        return null;
    }
}
