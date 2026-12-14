const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');

/**
 * Indian Number to Words Formatter
 */
function numberToWordsINR(amount) {
  if (!amount || isNaN(amount) || amount <= 0) return 'Rupees Zero Only';
  const num = Math.floor(amount);

  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertChunk(n) {
    let str = '';
    if (n >= 100) {
      str += units[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      str += units[n] + ' ';
    }
    return str.trim();
  }

  let words = '';
  const crore = Math.floor(num / 10000000);
  let rem = num % 10000000;
  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  const hundred = rem;

  if (crore > 0) words += convertChunk(crore) + ' Crore ';
  if (lakh > 0) words += convertChunk(lakh) + ' Lakh ';
  if (thousand > 0) words += convertChunk(thousand) + ' Thousand ';
  if (hundred > 0) words += convertChunk(hundred) + ' ';

  return ('Rupees ' + words.trim() + ' Only').replace(/\s+/g, ' ');
}

function fmtINR(val) {
  return '₹' + Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDateStr(d) {
  if (!d) return '—';
  const dateObj = new Date(d);
  return isNaN(dateObj.getTime())
    ? d
    : dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Generates the official 3-page Waqt Finance Loan Settlement Letter PDF Buffer
 */
async function generateSettlementPdf({
  loanId = '',
  borrowerName = 'Borrower',
  borrowerAddress = 'India',
  borrowerPhone = '',
  borrowerEmail = '',
  disbursedDate = '',
  dueDate = '',
  principal = 0,
  bankDisbursedAmount = 0,
  totalDue = 0,
  settlementAmount = 0,
  settlementDate = '',
  authSignatoryName = 'Collection Officer',
  authSignatoryRole = 'Authorized Signatory',
  authPlace = 'Jaipur, Rajasthan',
  borrowerPlace = 'Delhi, India',
}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        bufferPages: true,
      });

      const buffers = [];
      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      const logoPath = path.join(__dirname, '../../public/waqt_finance_logo.png');
      const hasLogo = fs.existsSync(logoPath);

      const todayFormatted = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const settlementWords = numberToWordsINR(settlementAmount);
      const footerText = 'Unit no 421, 4th Floor, MGF Metropolis Mall MG Road Gurugram Haryana -122002 | +91 9289119401';

      // ──────────────────────────────── PAGE 1 ────────────────────────────────
      // Header: Left (CIN, GSTIN), Center (Logo), Right (URL)
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#333333');
      doc.text('CIN: CIN-U67120RJ1995PTC009521', 40, 40, { width: 180 });
      doc.text('GSTIN: 08AAACW1509R1ZX', 40, 52, { width: 180 });

      if (hasLogo) {
        doc.image(logoPath, 275, 28, { width: 45, height: 45 });
      }

      doc.text('www.waqtfinance.com', 375, 45, { width: 180, align: 'right' });

      // Divider
      doc.moveTo(40, 82).lineTo(555, 82).strokeColor('#cccccc').lineWidth(0.8).stroke();

      // Company Title & Address
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#0f172a');
      doc.text('WAQT FINANCE PRIVATE LIMITED', 40, 92, { align: 'center' });

      doc.fontSize(8.5).font('Helvetica').fillColor('#475569');
      doc.text('Unit no 421, 4th Floor, MGF Metropolis Mall MG Road Gurugram Haryana -122002', 40, 107, { align: 'center' });
      doc.text('+91 9289119401   |   grievance@waqtfinance.com', 40, 119, { align: 'center' });

      // Title
      doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f172a');
      doc.text('LOAN SETTLEMENT LETTER', 40, 137, { align: 'center', underline: true });

      // Date & Recipient Details
      let currentY = 158;
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#1e293b');
      doc.text(`Letter Date: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(todayFormatted);

      currentY += 14;
      doc.font('Helvetica-Bold').text('To,', 40, currentY);
      currentY += 12;
      doc.font('Helvetica-Bold').fillColor('#0f172a').text(borrowerName, 40, currentY);
      currentY += 12;
      doc.font('Helvetica').fillColor('#334155').text(borrowerAddress, 40, currentY);
      currentY += 12;
      doc.text(`Email: ${borrowerEmail}   |   Phone: ${borrowerPhone}`, 40, currentY);

      currentY += 14;
      doc.font('Helvetica-Bold').fillColor('#0f172a').text(`Subject: Settlement of Loan Account – ${loanId}`, 40, currentY);

      currentY += 14;
      doc.font('Helvetica').fillColor('#334155').text(`Dear `, 40, currentY, { continued: true });
      doc.font('Helvetica-Bold').text(`${borrowerName},`);

      currentY += 13;
      const refText = `This is with reference to the Loan Agreement entered into between WAQT FINANCE PRIVATE LIMITED and ${borrowerName} under Loan Agreement No. ${loanId}, dated ${fmtDateStr(disbursedDate)}.`;
      doc.font('Helvetica').fillColor('#334155').text(refText, 40, currentY, { width: 515, align: 'justify', lineGap: 1.5 });

      currentY += 26;

      // Table of Particulars
      const tableTop = currentY;
      const tableX = 40;
      const col1Width = 250;
      const col2Width = 265;
      const rowHeight = 15;
      const tableRows = [
        ['Particular', 'Details'],
        ['Loan Agreement Number', loanId],
        ['Agreement Date', fmtDateStr(disbursedDate)],
        ['Borrower', borrowerName],
        ['Lender', 'WAQT FINANCE PRIVATE LIMITED'],
        ['Principal Loan Amount', fmtINR(principal)],
        ['Amount Disbursed', fmtINR(bankDisbursedAmount)],
        ['Original Repayment Amount', fmtINR(totalDue)],
        ['Original Due Date', fmtDateStr(dueDate)],
      ];

      tableRows.forEach((r, idx) => {
        const rowY = tableTop + idx * rowHeight;
        const isHeader = idx === 0;

        // Background
        if (isHeader) {
          doc.rect(tableX, rowY, col1Width + col2Width, rowHeight).fill('#f1f5f9');
        }

        // Borders
        doc.rect(tableX, rowY, col1Width, rowHeight).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
        doc.rect(tableX + col1Width, rowY, col2Width, rowHeight).strokeColor('#cbd5e1').lineWidth(0.5).stroke();

        // Text
        doc.fontSize(8).font(isHeader ? 'Helvetica-Bold' : 'Helvetica').fillColor(isHeader ? '#0f172a' : '#334155');
        doc.text(r[0], tableX + 8, rowY + 3.5, { width: col1Width - 16 });
        doc.font(isHeader || idx === 1 || idx === 6 ? 'Helvetica-Bold' : 'Helvetica').fillColor(isHeader || idx === 1 ? '#0f172a' : '#334155');
        doc.text(r[1], tableX + col1Width + 8, rowY + 3.5, { width: col2Width - 16 });
      });

      currentY = tableTop + tableRows.length * rowHeight + 12;

      // Clauses 1 - 5
      const clauses1to5 = [
        {
          num: '1. Settlement Amount',
          body: `The Lender has agreed to accept the following amount towards settlement of the outstanding dues:\nSettlement Amount: ${fmtINR(settlementAmount)}\nAmount in Words: ${settlementWords}`,
        },
        {
          num: '2. Settlement Payment Date',
          body: `The Borrower shall pay the settlement amount on or before ${settlementDate}. Payment shall be made only through the payment mode or account officially communicated or authorized by the Lender.`,
        },
        {
          num: '3. Full and Final Settlement',
          body: `Upon receipt and successful realization of the entire settlement amount within the stipulated period, the Lender shall treat the outstanding dues under Loan Agreement No. ${loanId} as settled, subject to applicable reconciliation, internal processes and applicable law.`,
        },
        {
          num: '4. Failure to Comply with Settlement Terms',
          body: `If the Borrower fails to pay the settlement amount within the stipulated period, or if any payment is dishonoured, reversed or not realized, the settlement arrangement may be cancelled/withdrawn and the Lender shall retain its rights and remedies under the applicable Loan Agreement and law.`,
        },
        {
          num: '5. Credit Bureau Reporting',
          body: `Any reporting, updating or modification of the loan account status with credit information companies/bureaus shall be carried out in accordance with applicable law and regulatory requirements.`,
        },
      ];

      clauses1to5.forEach((c) => {
        doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0f172a').text(c.num, 40, currentY);
        currentY += 10.5;
        doc.fontSize(8).font('Helvetica').fillColor('#334155').text(c.body, 40, currentY, { width: 515, align: 'justify', lineGap: 1.5 });
        currentY += doc.heightOfString(c.body, { width: 515, lineGap: 1.5 }) + 6.5;
      });

      // Page 1 Footer
      doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(footerText, 40, 800, { align: 'center', width: 515 });

      // ──────────────────────────────── PAGE 2 ────────────────────────────────
      doc.addPage();

      // Page 2 Header
      if (hasLogo) {
        doc.image(logoPath, 40, 36, { width: 14, height: 14 });
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#0f172a').text('WAQT FINANCE PRIVATE LIMITED', 58, 40);
      } else {
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#0f172a').text('WAQT FINANCE PRIVATE LIMITED', 40, 40);
      }
      doc.font('Helvetica').fillColor('#64748b').text(`Ref: ${loanId} / Settlement`, 375, 40, { width: 180, align: 'right' });
      doc.moveTo(40, 52).lineTo(555, 52).strokeColor('#e2e8f0').lineWidth(0.5).stroke();

      currentY = 70;

      const clauses6to8 = [
        {
          num: '6. No Waiver Until Full Payment',
          body: `Unless expressly confirmed otherwise in writing by the Lender, this settlement arrangement shall not constitute a waiver of the Lender's rights until the complete settlement amount has been received and realized.`,
        },
        {
          num: '7. Dispute Resolution',
          body: `Any dispute relating to this settlement or the underlying Loan Agreement shall be dealt with in accordance with the dispute-resolution provisions of the Loan Agreement.`,
        },
        {
          num: '8. Settlement Confirmation',
          body: `This letter records the settlement terms applicable to the above-mentioned loan account. The Borrower should retain this letter along with the payment receipt/transaction confirmation.`,
        },
      ];

      clauses6to8.forEach((c) => {
        doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0f172a').text(c.num, 40, currentY);
        currentY += 11;
        doc.fontSize(8).font('Helvetica').fillColor('#334155').text(c.body, 40, currentY, { width: 515, align: 'justify', lineGap: 1.5 });
        currentY += doc.heightOfString(c.body, { width: 515, lineGap: 1.5 }) + 10;
      });

      currentY += 20;

      // Signatory Section
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#0f172a').text('For WAQT FINANCE PRIVATE LIMITED', 40, currentY);
      currentY += 30;

      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#334155').text('Authorized Signatory', 40, currentY);
      currentY += 14;

      doc.fontSize(8).font('Helvetica-Bold').fillColor('#0f172a').text(`Name: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(authSignatoryName);
      currentY += 12;

      doc.font('Helvetica-Bold').text(`Designation: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(authSignatoryRole);
      currentY += 12;

      doc.font('Helvetica-Bold').text(`Date: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(todayFormatted);
      currentY += 12;

      doc.font('Helvetica-Bold').text(`Place: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(authPlace);

      currentY += 35;

      // Company Seal Box
      doc.font('Helvetica-Bold').fillColor('#0f172a').text('Company Seal', 40, currentY);
      currentY += 12;
      doc.circle(85, currentY + 35, 35).lineWidth(1.2).dash(4, { space: 3 }).strokeColor('#94a3b8').stroke();
      if (hasLogo) {
        doc.image(logoPath, 70, currentY + 14, { width: 30, height: 30 });
      }
      doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#94a3b8').text('WAQT FINANCE\nSEAL', 50, currentY + 48, { width: 70, align: 'center' });
      doc.undash();

      // Page 2 Footer
      doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(footerText, 40, 800, { align: 'center', width: 515 });

      // ──────────────────────────────── PAGE 3 ────────────────────────────────
      doc.addPage();

      // Page 3 Header
      if (hasLogo) {
        doc.image(logoPath, 40, 36, { width: 14, height: 14 });
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#0f172a').text('WAQT FINANCE PRIVATE LIMITED', 58, 40);
      } else {
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#0f172a').text('WAQT FINANCE PRIVATE LIMITED', 40, 40);
      }
      doc.font('Helvetica').fillColor('#64748b').text(`Ref: ${loanId} / Settlement`, 375, 40, { width: 180, align: 'right' });
      doc.moveTo(40, 52).lineTo(555, 52).strokeColor('#e2e8f0').lineWidth(0.5).stroke();

      currentY = 80;

      doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f172a').text('BORROWER ACKNOWLEDGEMENT', 40, currentY, { align: 'center', underline: true });

      currentY += 40;

      const ackStatement = `I, ${borrowerName}, acknowledge that I have read and understood the settlement terms stated above and agree to comply with the payment terms specified in this letter.`;
      doc.fontSize(9).font('Helvetica').fillColor('#1e293b').text(ackStatement, 40, currentY, { width: 515, align: 'justify', lineGap: 2 });

      currentY += 50;

      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0f172a').text(`Borrower Name: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(borrowerName);
      currentY += 25;

      doc.font('Helvetica-Bold').text(`Signature: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text('________________________________________');
      currentY += 25;

      doc.font('Helvetica-Bold').text(`Date: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(todayFormatted);
      currentY += 25;

      doc.font('Helvetica-Bold').text(`Place: `, 40, currentY, { continued: true });
      doc.font('Helvetica').text(borrowerPlace);

      // Page 3 Footer
      doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(footerText, 40, 800, { align: 'center', width: 515 });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateSettlementPdf,
  numberToWordsINR,
};
