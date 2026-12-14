#!/usr/bin/env python3
"""
clean_pdf.py
Strips empty-password or user-supplied encryption from bank statement PDF so upstream analyzer can read it without false-positive 102 password errors.
"""
import sys
import os

def clean_pdf(input_path, output_path, password=""):
    try:
        try:
            import pymupdf as fitz
        except ImportError:
            import fitz
        doc = fitz.open(input_path)
        if doc.is_encrypted:
            if password:
                doc.authenticate(password)
            else:
                doc.authenticate("")
        doc.save(output_path, deflate=True)
        return True
    except Exception as e:
        # Fallback to pypdf
        try:
            import pypdf
            reader = pypdf.PdfReader(input_path)
            if reader.is_encrypted:
                try:
                    reader.decrypt(password or "")
                except Exception:
                    pass
            writer = pypdf.PdfWriter()
            for page in reader.pages:
                writer.add_page(page)
            with open(output_path, 'wb') as f:
                writer.write(f)
            return True
        except Exception as e2:
            try:
                import PyPDF2
                reader = PyPDF2.PdfReader(input_path)
                if reader.is_encrypted:
                    try:
                        reader.decrypt(password or "")
                    except Exception:
                        pass
                writer = PyPDF2.PdfWriter()
                for page in reader.pages:
                    writer.add_page(page)
                with open(output_path, 'wb') as f:
                    writer.write(f)
                return True
            except Exception as e3:
                sys.stderr.write(f"Clean PDF failed: {str(e)}\n{str(e2)}\n{str(e3)}\n")
                return False

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: clean_pdf.py <input> <output> [password]")
        sys.exit(1)
    in_file = sys.argv[1]
    out_file = sys.argv[2]
    pwd = sys.argv[3] if len(sys.argv) > 3 else ""
    success = clean_pdf(in_file, out_file, pwd)
    sys.exit(0 if success else 1)
