export type AgentLanguage = 'en' | 'hi' | 'mr';

export function normalizeLanguage(lang?: string): AgentLanguage {
  if (lang === 'en' || lang === 'hi' || lang === 'mr') return lang;
  return 'hi';
}

export function getCustomerAddedReply(
  language: AgentLanguage,
  name: string,
  created: boolean,
  khata: number
): string {
  if (language === 'en') {
    if (created) {
      return `New buyer ${name} added with zero pending dues. Please tell me the produce items.`;
    }
    return khata > 0
      ? `Found ${name}, pending buyer dues are ${khata} rupees. Please tell me the produce items.`
      : `Found ${name}, no pending dues. Please tell me the produce items.`;
  }
  if (language === 'mr') {
    if (created) {
      return `नवीन खरेदीदार ${name} जोडला आहे, कोणतीही थकबाकी नाही. आता माल सांगा.`;
    }
    return khata > 0
      ? `${name} सापडले, त्यांची ${khata} रुपये जुनी थकबाकी आहे. आता माल सांगा.`
      : `${name} सापडले, कोणतीही जुनी थकबाकी नाही. आता माल सांगा.`;
  }
  // hi (Hinglish)
  if (created) {
    return `Naya buyer ${name} add ho gaya hai, koi purana khata nahi hai. Ab produce items bataiye.`;
  }
  return khata > 0
    ? `${name} mil gaye, inka ${khata} rupaye purana khata baaki hai. Ab produce items bataiye.`
    : `${name} mil gaye, koi purana khata baaki nahi hai. Ab produce items bataiye.`;
}

export function getAskPhoneReply(language: AgentLanguage, name: string): string {
  if (language === 'en') return `${name} added. Now please tell me the 10 digit contact number.`;
  if (language === 'mr') return `${name} जोडले आहे. आता १० अंकी संपर्क क्रमांक सांगा.`;
  return `${name} add ho gaya. Ab contact number bataiye.`;
}

export function getInvalidPhoneReply(language: AgentLanguage): string {
  if (language === 'en') return 'Please tell me a valid 10 digit contact number, or say skip.';
  if (language === 'mr') return 'कृपया १० अंकी संपर्क क्रमांक सांगा, किंवा skip म्हणा.';
  return 'Kripya 10 digit contact number bataiye, ya skip boliye.';
}

export function getAskEmailReply(language: AgentLanguage, name: string): string {
  if (language === 'en') {
    return `${name} saved. Please tell me the buyer Gmail for the PDF receipt, type it manually, or say skip.`;
  }
  if (language === 'mr') {
    return `${name} जतन झाले. PDF पावतीसाठी खरेदीदाराचा Gmail सांगा, स्वतः टाइप करा किंवा skip म्हणा.`;
  }
  return `${name} save ho gaya. PDF bill bhejne ke liye buyer ka Gmail bataiye, manually type karein, ya skip boliye.`;
}

export function getInvalidEmailReply(language: AgentLanguage): string {
  if (language === 'en') return 'Please tell me a valid Gmail address, type it manually, or say skip.';
  if (language === 'mr') return 'कृपया वैध Gmail पत्ता सांगा, स्वतः टाइप करा किंवा skip म्हणा.';
  return 'Kripya sahi Gmail address bataiye, manually type karein, ya skip boliye.';
}

export function getEmailSavedReply(language: AgentLanguage, email: string): string {
  if (language === 'en') return `Saved Gmail ${email} for PDF receipts. Now tell me the produce items.`;
  if (language === 'mr') return `PDF पावतीसाठी ${email} जतन केले आहे. आता माल सांगा.`;
  return `PDF bill ke liye ${email} save ho gaya hai. Ab produce items bataiye.`;
}

export function getAskCustomerFallback(language: AgentLanguage): string {
  if (language === 'en') return 'Please tell me the buyer name or phone number.';
  if (language === 'mr') return 'कृपया खरेदीदाराचे नाव किंवा फोन नंबर सांगा.';
  return 'Buyer ka naam ya phone number bataiye.';
}

export function getRealizationSummaryReply(
  language: AgentLanguage,
  todaySales: number,
  todayExpenses: number,
  netProfit: number
): string {
  if (language === 'en') {
    return `Today's gross produce sales are ${todaySales} rupees, transport and mandi costs are ${todayExpenses} rupees, and net farmer realization is ${netProfit} rupees.`;
  }
  if (language === 'mr') {
    return `आजची एकूण विक्री ${todaySales} रुपये, वाहतूक आणि मंडी खर्च ${todayExpenses} रुपये, आणि शेतकऱ्यांची निव्वळ कमाई ${netProfit} रुपये आहे.`;
  }
  return `Aaj ki gross produce sales ${todaySales} rupaye, transport aur mandi kharch ${todayExpenses} rupaye, aur net farmer realization ${netProfit} rupaye hai.`;
}

export function getOutOfStockWarning(
  language: AgentLanguage,
  productName: string,
  substituteName?: string
): string {
  if (language === 'en') {
    return `${productName} is out of stock.${substituteName ? ` Should I add ${substituteName} instead?` : ''}`;
  }
  if (language === 'mr') {
    return `${productName} स्टॉकमध्ये नाही.${substituteName ? ` त्याऐवजी ${substituteName} जोडू का?` : ''}`;
  }
  return `${productName} out of stock hai.${substituteName ? ` Kya iski jagah ${substituteName} add karun?` : ''}`;
}

export function getLowStockWarning(
  language: AgentLanguage,
  productName: string,
  stockQty: number,
  unit: string
): string {
  if (language === 'en') {
    return `Only ${stockQty} ${unit} of ${productName} left in stock, added available quantity.`;
  }
  if (language === 'mr') {
    return `${productName} चा फक्त ${stockQty} ${unit} स्टॉक शिल्लक आहे, तेवढाच जोडला आहे.`;
  }
  return `${productName} ke sirf ${stockQty} ${unit} bache hain, wahi add kiye hain.`;
}
