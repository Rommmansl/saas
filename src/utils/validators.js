const isValidEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };
  
  const isValidRussianPhone = (phone) => {
    const phoneRegex = /^(\+7|7|8)?[\s\-]?\(?[489][0-9]{2}\)?[\s\-]?[0-9]{3}[\s\-]?[0-9]{2}[\s\-]?[0-9]{2}$/;
    return phoneRegex.test(phone);
  };
  
  const isValidINN = (inn) => {
    if (!/^\d{10}$/.test(inn) && !/^\d{12}$/.test(inn)) {
      return false;
    }
  
    // Проверка контрольных цифр для 10-значного ИНН
    if (inn.length === 10) {
      const weights = [2, 4, 10, 3, 5, 9, 4, 6, 8];
      let sum = 0;
      
      for (let i = 0; i < 9; i++) {
        sum += parseInt(inn[i]) * weights[i];
      }
      
      const control = (sum % 11) % 10;
      return control === parseInt(inn[9]);
    }
  
    // Проверка контрольных цифр для 12-значного ИНН
    if (inn.length === 12) {
      const weights1 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
      const weights2 = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
      
      let sum1 = 0;
      let sum2 = 0;
      
      for (let i = 0; i < 10; i++) {
        sum1 += parseInt(inn[i]) * weights1[i];
      }
      
      const control1 = (sum1 % 11) % 10;
      
      for (let i = 0; i < 11; i++) {
        sum2 += parseInt(inn[i]) * weights2[i];
      }
      
      const control2 = (sum2 % 11) % 10;
      
      return control1 === parseInt(inn[10]) && control2 === parseInt(inn[11]);
    }
  
    return false;
  };
  
  const isValidCardNumber = (cardNumber) => {
    const cleaned = cardNumber.replace(/\D/g, '');
    
    if (cleaned.length < 13 || cleaned.length > 19) {
      return false;
    }
  
    let sum = 0;
    let shouldDouble = false;
    
    for (let i = cleaned.length - 1; i >= 0; i--) {
      let digit = parseInt(cleaned.charAt(i));
      
      if (shouldDouble) {
        digit *= 2;
        if (digit > 9) {
          digit -= 9;
        }
      }
      
      sum += digit;
      shouldDouble = !shouldDouble;
    }
    
    return sum % 10 === 0;
  };
  
  const isValidCardExpiry = (month, year) => {
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    
    const expiryYear = parseInt(year);
    const expiryMonth = parseInt(month);
    
    if (expiryYear < currentYear) {
      return false;
    }
    
    if (expiryYear === currentYear && expiryMonth < currentMonth) {
      return false;
    }
    
    if (expiryMonth < 1 || expiryMonth > 12) {
      return false;
    }
    
    return true;
  };
  
  const maskCardNumber = (cardNumber) => {
    if (!cardNumber) return '';
    
    const cleaned = cardNumber.replace(/\D/g, '');
    if (cleaned.length < 4) return cardNumber;
    
    const lastFour = cleaned.slice(-4);
    return `**** **** **** ${lastFour}`;
  };
  
  const maskEmail = (email) => {
    if (!email) return '';
    
    const [localPart, domain] = email.split('@');
    if (!localPart || !domain) return email;
    
    const maskedLocal = localPart.length > 2 
      ? `${localPart[0]}${'*'.repeat(Math.min(localPart.length - 2, 3))}${localPart.slice(-1)}`
      : localPart;
    
    return `${maskedLocal}@${domain}`;
  };
  
  const isValidAmount = (amount, min = 100, max = 10000000) => {
    const numAmount = parseInt(amount);
    return !isNaN(numAmount) && numAmount >= min && numAmount <= max;
  };
  
  const isValidUUID = (uuid) => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  };
  
  module.exports = {
    isValidEmail,
    isValidRussianPhone,
    isValidINN,
    isValidCardNumber,
    isValidCardExpiry,
    maskCardNumber,
    maskEmail,
    isValidAmount,
    isValidUUID
  };