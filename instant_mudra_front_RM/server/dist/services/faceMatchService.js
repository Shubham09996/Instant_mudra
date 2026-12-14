"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FaceMatchService = void 0;
const fs = require("fs");
const path = require("path");
const axios_1 = __importDefault(require("axios"));
const openai_1 = __importDefault(require("openai"));
const fileStorageService_1 = require("./fileStorageService");
class FaceMatchService {
    /**
     * Helper to extract embedded JPEG/image buffer from a PDF buffer (e.g. uploaded Aadhaar PDF)
     */
    static extractImageFromPdfBuffer(pdfBuffer) {
        if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length < 50)
            return null;
        try {
            // 1. Direct JPEG header search (many PDFs embed raw JPEG stream with SOI 0xFF 0xD8 0xFF ... EOI 0xFF 0xD9)
            const startIdx = pdfBuffer.indexOf(Buffer.from([0xFF, 0xD8, 0xFF]));
            if (startIdx !== -1) {
                const endIdx = pdfBuffer.lastIndexOf(Buffer.from([0xFF, 0xD9]));
                if (endIdx > startIdx + 100) {
                    return pdfBuffer.subarray(startIdx, endIdx + 2);
                }
            }
            // 2. Scan FlateDecode streams for embedded Image XObjects (e.g. CamScanner / iLovePDF / Scanner PDFs)
            const contentStr = pdfBuffer.toString('latin1');
            let searchPos = 0;
            const zlib = require('zlib');
            while ((searchPos = contentStr.indexOf('/Subtype /Image', searchPos)) !== -1) {
                const streamIdx = contentStr.indexOf('stream', searchPos);
                const endStreamIdx = contentStr.indexOf('endstream', streamIdx);
                if (streamIdx !== -1 && endStreamIdx !== -1) {
                    let dataStart = streamIdx + 6;
                    while (dataStart < endStreamIdx && (pdfBuffer[dataStart] === 0x0D || pdfBuffer[dataStart] === 0x0A)) {
                        dataStart++;
                    }
                    const rawStream = pdfBuffer.subarray(dataStart, endStreamIdx);
                    try {
                        const inflated = zlib.inflateSync(rawStream);
                        if (inflated.length > 500) {
                            return inflated;
                        }
                    }
                    catch (_) { }
                }
                searchPos = endStreamIdx + 9;
            }
        }
        catch (e) {
            console.warn('[FaceMatchService] extractImageFromPdfBuffer error:', e.message);
        }
        return null;
    }
    /**
     * Resolve any image input (URL, local file path, Buffer, or Base64 data) into a Data URL for OpenAI Vision.
     */
    static async resolveToDataUrl(input) {
        if (!input)
            return null;
        // 1. Buffer input
        if (Buffer.isBuffer(input)) {
            if (input.subarray(0, 4).toString() === '%PDF') {
                const imgBuf = this.extractImageFromPdfBuffer(input);
                if (imgBuf) {
                    return `data:image/jpeg;base64,${imgBuf.toString('base64')}`;
                }
            }
            return `data:image/jpeg;base64,${input.toString('base64')}`;
        }
        if (typeof input === 'string') {
            const trimmed = input.trim();
            if (!trimmed)
                return null;
            // 2. Already formatted data URL
            if (trimmed.startsWith('data:image/')) {
                return trimmed;
            }
            // 3. Detect Base64 image payloads by signature headers
            if (trimmed.startsWith('/9j/')) {
                return `data:image/jpeg;base64,${trimmed}`;
            }
            if (trimmed.startsWith('iVBORw0KGgo')) {
                return `data:image/png;base64,${trimmed}`;
            }
            if (trimmed.startsWith('UklGR')) {
                return `data:image/webp;base64,${trimmed}`;
            }
            if (trimmed.startsWith('R0lGOD')) {
                return `data:image/gif;base64,${trimmed}`;
            }
            // 4. If long raw base64 string (no URL prefix, length > 300, valid base64 chars)
            if (trimmed.length > 300 && !trimmed.startsWith('http') && !trimmed.startsWith('/') && !trimmed.startsWith('\\') && !trimmed.includes(':') && /^[A-Za-z0-9+/=]+$/.test(trimmed.substring(0, 100))) {
                return `data:image/jpeg;base64,${trimmed}`;
            }
            // 5. HTTP / HTTPS URL - Download and convert to Data URL
            if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
                try {
                    const resp = await axios_1.default.get(trimmed, { responseType: 'arraybuffer', timeout: 15000 });
                    if (resp.status === 200 && resp.data) {
                        const buf = Buffer.from(resp.data);
                        if (buf.subarray(0, 4).toString() === '%PDF' || (resp.headers['content-type'] && resp.headers['content-type'].includes('pdf'))) {
                            const imgBuf = this.extractImageFromPdfBuffer(buf);
                            if (imgBuf) {
                                return `data:image/jpeg;base64,${imgBuf.toString('base64')}`;
                            }
                        }
                        const contentType = resp.headers['content-type'] || 'image/jpeg';
                        return `data:${contentType};base64,${buf.toString('base64')}`;
                    }
                }
                catch (e) {
                    console.warn('[FaceMatchService] Failed to download image from URL:', trimmed, e.message);
                }
            }
            // 6. Check Local Filesystem & centralized customer_documents (only if string is reasonable path length)
            if (trimmed.length < 500) {
                const fileName = path.basename(trimmed.split('?')[0]);
                const cleanPath = trimmed.replace(/^[\\\/]+/, '');
                const storageDir = fileStorageService_1.FileStorageService.getUploadBaseDir();
                const possiblePaths = [
                    trimmed,
                    fileStorageService_1.FileStorageService.getLocalDiskPath(trimmed),
                    fileStorageService_1.FileStorageService.getLocalDiskPath(fileName),
                    path.join(storageDir, fileName),
                    path.join(storageDir, cleanPath),
                    path.join((process.env.DOCUMENT_STORAGE_PATH || (fs.existsSync('/home/friendlysalary/customer_documents') ? '/home/friendlysalary/customer_documents' : '/home/friendlysalary/customer_documents')), fileName),
                    path.join((process.env.DOCUMENT_STORAGE_PATH || (fs.existsSync('/home/friendlysalary/customer_documents') ? '/home/friendlysalary/customer_documents' : '/home/friendlysalary/customer_documents')), cleanPath),
                    path.join(process.cwd(), cleanPath),
                    path.join(process.cwd(), 'customer_documents', fileName),
                    path.join(process.cwd(), 'customer_documents', cleanPath),
                    path.join(process.cwd(), 'uploads', fileName),
                    path.join(process.cwd(), 'uploads', cleanPath),
                    path.join(process.cwd(), 'server', cleanPath),
                    path.join(__dirname, '../../..', cleanPath),
                    path.join(__dirname, '../../', cleanPath),
                    path.join(__dirname, '../../..', 'server', cleanPath),
                ];
                for (const p of possiblePaths) {
                    try {
                        if (p && fs.existsSync(p) && fs.statSync(p).isFile()) {
                            const buf = fs.readFileSync(p);
                            if (buf.subarray(0, 4).toString() === '%PDF' || p.toLowerCase().endsWith('.pdf')) {
                                const imgBuf = this.extractImageFromPdfBuffer(buf);
                                if (imgBuf) {
                                    return `data:image/jpeg;base64,${imgBuf.toString('base64')}`;
                                }
                            }
                            const ext = path.extname(p).toLowerCase();
                            const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
                            return `data:${mime};base64,${buf.toString('base64')}`;
                        }
                    }
                    catch (_) { }
                }
                // 7. Remote fallback mirror URLs for production
                const remoteUrls = [
                    `https://friendlysalary.site/customer_documents/${fileName}`,
                    `https://friendlysalary.site/${cleanPath}`,
                    `https://friendlysalary.com/customer_documents/${fileName}`,
                    `https://tlc.friendlysalary.com/customer_documents/${fileName}`,
                    `https://friendlysalary.com/${cleanPath}`,
                    `https://api.friendlysalary.com/TLCNEW/customer_documents/${fileName}`,
                    `https://api.friendlysalary.com/TLCNEW/${cleanPath}`
                ];
                for (const url of remoteUrls) {
                    if (url === trimmed)
                        continue;
                    try {
                        const resp = await axios_1.default.get(url, { responseType: 'arraybuffer', timeout: 5000 });
                        if (resp.status === 200 && resp.data) {
                            const buf = Buffer.from(resp.data);
                            if (buf.subarray(0, 4).toString() === '%PDF' || (resp.headers['content-type'] && resp.headers['content-type'].includes('pdf'))) {
                                const imgBuf = this.extractImageFromPdfBuffer(buf);
                                if (imgBuf) {
                                    return `data:image/jpeg;base64,${imgBuf.toString('base64')}`;
                                }
                            }
                            const contentType = resp.headers['content-type'] || 'image/jpeg';
                            return `data:${contentType};base64,${buf.toString('base64')}`;
                        }
                    }
                    catch (_) { }
                }
            }
            // 8. Fallback clean base64 string
            const cleanBase64 = trimmed.replace(/^data:image\/\w+;base64,/, '');
            if (cleanBase64.length > 100) {
                return `data:image/jpeg;base64,${cleanBase64}`;
            }
        }
        return null;
    }
    /**
     * AI Multi-Modal Face Verification & Forensic Biometric Matching using OpenAI Vision.
     */
    static async analyzeFaceMatchWithOpenAI(selfieInput, aadhaarPhotoInput) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
            throw new Error('OpenAI API key not configured on server. Please add OPENAI_API_KEY to server/.env');
        }
        const [selfieDataUrl, aadhaarDataUrl] = await Promise.all([
            this.resolveToDataUrl(selfieInput),
            this.resolveToDataUrl(aadhaarPhotoInput)
        ]);
        if (!selfieDataUrl || !aadhaarDataUrl) {
            return {
                face_match: false,
                match_status: "UNABLE_TO_VERIFY",
                match_score: 0,
                confidence: "LOW",
                result: "Unable to Verify",
                message: "Aadhaar reference photo or Live Selfie image could not be loaded or is missing for AI comparison.",
                analysis: {
                    facial_structure: "Reference document or live selfie image is missing / inaccessible.",
                    eyes: "Unable to compare eye geometry due to missing image input.",
                    nose: "Unable to evaluate nasal morphology.",
                    mouth: "Unable to analyze oral & lip structure.",
                    jawline_chin: "Unable to analyze mandibular contour.",
                    overall_similarity: "Comparison incomplete: images unavailable."
                },
                verification_quality: "POOR",
                liveness_assessment: {
                    status: "FAIL",
                    details: "Missing selfie or reference document photo."
                },
                identified_variations: ["Missing input image"],
                age_delta_assessment: "N/A"
            };
        }
        const openai = new openai_1.default({ apiKey });
        const systemPrompt = `You are the Senior Forensic Facial Biometrician & AI Verification Engine for an Indian Digital Lending NBFC / Fintech platform.
Your mission is to perform an authoritative, multi-factor forensic facial biometric comparison between:
- Image 1: Reference Identity Document Photo (extracted from Government Identity database / UIDAI Aadhaar / PAN card / Passport). Note: If Image 1 contains a full ID card or document, automatically locate and focus on the portrait identity photograph.
- Image 2: Live Customer Selfie (captured during loan application on mobile web camera).

===================================================================
CRITICAL BIOMETRIC & INDIAN IDENTITY CONTEXT:
===================================================================
1. Aadhaar / PAN Photos vs Live Selfies:
   - Aadhaar/PAN photos are often taken 3 to 15 years prior, using legacy low-resolution government webcams or flat document scanners (often compressed, slightly blurred, flat fluorescent lighting, younger age).
   - Live Selfies are high-resolution mobile front-camera photos (wide-angle ~24-28mm lens causing slight perspective/barrel distortion, natural lighting, current age).
   - INVARIANT SKELETAL LANDMARKS DO NOT CHANGE with age or styling. You MUST base your verification strictly on invariant anatomical geometry.

2. TOLERATED COSMETIC & TEMPORAL VARIATIONS (DO NOT PENALIZE):
   - Natural Age Progression: Maturation, skin tone variation, minor wrinkles, hairline recession.
   - Weight Fluctuations: Fuller or leaner cheeks while core cranial bone structure persists.
   - Facial Hair: Clean-shaven in ID vs full beard, stubble, mustache, or goatee in Selfie (or vice versa). You must look past facial hair to analyze upper cheekbones, eye spacing, nose bridge, and forehead proportions!
   - Headwear & Cultural Styling: Turbans, pagri, caps, hijabs, bindis, tilak, or altered hairstyles.
   - Eyeglasses / Spectacles: Frames present in one image and absent in another.
   - Camera & Expression: Neutral passport expression vs natural slight smile or head tilt.

3. FORENSIC ANATOMICAL LANDMARKS TO EVALUATE:
   1. Craniofacial Skeleton & Proportions: Inter-pupillary distance ratio relative to face width, vertical facial thirds (forehead to brow, brow to subnasale, subnasale to chin).
   2. Orbital & Ocular Anatomy: Inter-canthal distance (space between inner eye corners), eye aperture shape, supraorbital ridge prominence, eye socket alignment.
   3. Nasal Morphology: Nasal bridge curvature, nasal root depth, apex (tip) contour, alar base width relative to inter-canthal distance.
   4. Perioral & Lip Geometry: Philtrum column curvature and depth, Cupid's bow contour, upper-to-lower lip proportion, mouth corner width.
   5. Mandibular & Chin Contour: Gonial angle (jaw corner), mental protuberance (chin tip) shape (square, pointed, rounded, cleft chin).
   6. Malar (Cheekbone) Prominence & Symmetry: Zygomatic arch projection and midface symmetry.
   7. Liveness & Anti-Spoofing (PAD): Verify that Image 2 shows a genuine live human subject with natural depth and illumination, and not a printed paper, digital screen replay, cutout, or mask.

===================================================================
SCORING CALIBRATION RUBRIC:
===================================================================
- 88 – 100: STRONG MATCH (Unequivocal biometric match. Invariant craniofacial landmarks, orbital-nasal proportions, and bone geometry align decisively).
- 78 – 87: CONFIRMED MATCH (Clear biometric match. Core skeletal landmarks correspond accurately; age delta, beard, or lighting differences properly accounted for).
- 65 – 77: REVIEW / PROBABLE MATCH (Probable match with moderate ambiguity due to extreme age gap, heavy beard masking jawline, or heavy blur. Manual underwriter verification recommended).
- 45 – 64: INCONCLUSIVE / SUSPICIOUS (Notable structural discrepancies in bone geometry or eye-to-nose proportions).
- 0 – 44: DEFINITE MISMATCH (Different individuals. Fundamentally conflicting bone architecture).

===================================================================
OUTPUT FORMAT:
===================================================================
You MUST return ONLY a valid JSON object matching this exact schema:
{
  "face_match": true,
  "match_status": "MATCH",
  "match_score": 92.5,
  "confidence": "HIGH",
  "verification_quality": "GOOD",
  "result": "Face Match Confirmed",
  "message": "Comprehensive, professional forensic explanation explaining the biometric comparison with anatomical rationale in 2-3 clear sentences.",
  "analysis": {
    "facial_structure": "Observation on cranial geometry, facial thirds, and symmetry with percentage (e.g. '94% - Invariant cranial proportions and vertical thirds correspond closely.')",
    "eyes": "Observation on inter-canthal distance, eye shape, orbital ridge (e.g. '93% - Inter-pupillary and canthal distance ratios align accurately with nasal bridge.')",
    "nose": "Observation on nasal bridge, tip contour, alar base ratio (e.g. '91% - Nasal root angle and alar base width match reference identity.')",
    "mouth": "Observation on philtrum, vermilion borders, lip proportions (e.g. '90% - Philtrum depth and lip symmetry match consistently.')",
    "jawline_chin": "Observation on mandibular contour, gonial angle, chin apex (e.g. '92% - Chin apex and mandibular bone structure align despite facial styling.')",
    "overall_similarity": "Final forensic synthesis of invariant facial landmarks (e.g. '92% - High forensic facial landmark consistency confirming identical individual.')"
  },
  "liveness_assessment": {
    "status": "PASS",
    "details": "Live 3D capture confirmed with natural lighting and depth; no screen or print spoofing detected."
  },
  "identified_variations": [
    "e.g. Natural age progression delta accounted for (~5-8 years)",
    "e.g. Facial hair difference (beard/mustache) accounted for",
    "e.g. Front camera lens perspective distortion accounted for"
  ],
  "age_delta_assessment": "Estimated temporal age difference between document photo and live selfie, explaining why invariant bone landmarks confirm identity."
}`;
        const userPrompt = `Perform an exhaustive, forensic-grade AI Face Biometric Verification comparison between these two images:
- Image 1: Reference Identity Document Photo (Aadhaar / PAN / Government Record)
- Image 2: Live Captured Customer Selfie

Examine all invariant facial bone landmarks, orbital geometry, nasal morphology, perioral proportions, and anti-spoofing indicators. Return your analysis strictly as JSON.`;
        // Try with gpt-4o first, fallback to gpt-4o-mini if necessary
        const models = ['gpt-4o', 'gpt-4o-mini'];
        let lastError = null;
        for (const model of models) {
            try {
                const completion = await openai.chat.completions.create({
                    model: model,
                    messages: [
                        {
                            role: 'system',
                            content: systemPrompt
                        },
                        {
                            role: 'user',
                            content: [
                                {
                                    type: 'text',
                                    text: userPrompt
                                },
                                {
                                    type: 'image_url',
                                    image_url: {
                                        url: aadhaarDataUrl,
                                        detail: 'high'
                                    }
                                },
                                {
                                    type: 'image_url',
                                    image_url: {
                                        url: selfieDataUrl,
                                        detail: 'high'
                                    }
                                }
                            ]
                        }
                    ],
                    response_format: { type: 'json_object' },
                    temperature: 0.1
                });
                const responseContent = completion.choices[0]?.message?.content;
                if (!responseContent) {
                    throw new Error('OpenAI returned empty response content');
                }
                // Clean possible markdown code fence wrapping
                let cleanJson = responseContent.trim();
                if (cleanJson.startsWith('```json')) {
                    cleanJson = cleanJson.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
                }
                else if (cleanJson.startsWith('```')) {
                    cleanJson = cleanJson.replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
                }
                const parsed = JSON.parse(cleanJson);
                // Sanitize and ensure all fields are present
                parsed.match_score = Math.min(100, Math.max(0, Number(parsed.match_score) || 0));
                parsed.face_match = parsed.match_score >= 70;
                if (!parsed.match_status) {
                    parsed.match_status = parsed.match_score >= 78 ? 'MATCH' : parsed.match_score >= 65 ? 'REVIEW' : 'NO_MATCH';
                }
                if (!parsed.confidence) {
                    parsed.confidence = parsed.match_score >= 78 ? 'HIGH' : parsed.match_score >= 60 ? 'MEDIUM' : 'LOW';
                }
                if (!parsed.verification_quality) {
                    parsed.verification_quality = 'GOOD';
                }
                return parsed;
            }
            catch (err) {
                lastError = err;
                console.warn(`[FaceMatchService] Model ${model} failed:`, err.message);
            }
        }
        throw lastError || new Error('All OpenAI vision models failed to process face match');
    }
    /**
     * Fallback comparison helper when external API is unreachable
     */
    static async compareSelfieAndAadhaar(selfieInput, aadhaarPhotoInput) {
        if (!selfieInput || !aadhaarPhotoInput) {
            return {
                face_match: false,
                match_status: 'NO_PHOTO',
                match_score: 0,
                confidence: 'LOW',
                result: 'No Photo',
                message: 'Aadhaar reference photo or Live Selfie image was not found for comparison.',
                analysis: {
                    facial_structure: 'No photo provided',
                    eyes: 'No photo provided',
                    nose: 'No photo provided',
                    mouth: 'No photo provided',
                    jawline_chin: 'No photo provided',
                    overall_similarity: 'Low'
                },
                verification_quality: 'POOR'
            };
        }
        try {
            return await this.analyzeFaceMatchWithOpenAI(selfieInput, aadhaarPhotoInput);
        }
        catch (err) {
            console.error('[FaceMatchService] AI comparison error:', err.message);
            return {
                face_match: false,
                match_status: 'REVIEW',
                match_score: 0,
                confidence: 'LOW',
                result: 'Verification Error',
                message: `AI Face Matching service error: ${err.message}`,
                analysis: {
                    facial_structure: 'Service unavailable',
                    eyes: 'Service unavailable',
                    nose: 'Service unavailable',
                    mouth: 'Service unavailable',
                    jawline_chin: 'Service unavailable',
                    overall_similarity: 'Unknown'
                },
                verification_quality: 'POOR'
            };
        }
    }
}
exports.FaceMatchService = FaceMatchService;
