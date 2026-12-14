import React, { useRef, useEffect } from 'react';

/**
 * Interactive Multi-Digit OTP Input Grid (6-Digit)
 * Features:
 * - Separate individual input boxes with smooth focus highlighting
 * - Automatic focus shifting to the next input box on digit entry
 * - Backspace handling to shift focus back to previous box
 * - Clipboard Paste support (auto-distributes 6 digits across boxes)
 * - Arrow key navigation (Left/Right)
 * - Numeric virtual keyboard on mobile devices
 */
export default function OtpInputGrid({ value = '', onChange, length = 6, disabled = false, autoFocus = true }) {
  const inputRefs = useRef([]);

  // Ensure value is padded/sliced to length
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  useEffect(() => {
    if (autoFocus && inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, [autoFocus]);

  const handleInputChange = (index, e) => {
    const rawChar = e.target.value;
    const digit = rawChar.replace(/\D/g, '').slice(-1);

    const newDigits = [...digits];
    newDigits[index] = digit;
    const newOtp = newDigits.join('');
    onChange(newOtp);

    // If a digit was entered, jump focus to the next input box
    if (digit && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
      inputRefs.current[index + 1]?.select();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        // Current box is empty, jump back and clear previous
        const newDigits = [...digits];
        newDigits[index - 1] = '';
        onChange(newDigits.join(''));
        inputRefs.current[index - 1]?.focus();
      } else {
        // Clear current box
        const newDigits = [...digits];
        newDigits[index] = '';
        onChange(newDigits.join(''));
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
      inputRefs.current[index - 1]?.select();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
      inputRefs.current[index + 1]?.select();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pastedData) return;

    onChange(pastedData);
    const targetFocusIndex = Math.min(pastedData.length, length - 1);
    inputRefs.current[targetFocusIndex]?.focus();
  };

  return (
    <div className="w-full flex items-center justify-between gap-1.5 sm:gap-2.5 my-2">
      {Array.from({ length }).map((_, index) => {
        const isFilled = Boolean(digits[index]);
        return (
          <input
            key={index}
            ref={(el) => (inputRefs.current[index] = el)}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            disabled={disabled}
            value={digits[index]}
            onChange={(e) => handleInputChange(index, e)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            aria-label={`Digit ${index + 1} of ${length}`}
            className={`
              w-11 h-13 sm:w-13 sm:h-14 
              text-center text-xl sm:text-2xl font-black 
              rounded-xl sm:rounded-2xl 
              transition-all duration-200 outline-none
              ${disabled ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400' : 'cursor-text'}
              ${isFilled 
                ? 'bg-white border-2 border-[#0d9488] text-slate-900 shadow-sm shadow-[#0d9488]/10 ring-2 ring-[#0d9488]/15' 
                : 'bg-slate-100/90 hover:bg-slate-100 border border-slate-200/80 text-slate-900 focus:bg-white focus:border-[#0d9488] focus:ring-4 focus:ring-[#0d9488]/15 focus:shadow-md'
              }
            `}
          />
        );
      })}
    </div>
  );
}
