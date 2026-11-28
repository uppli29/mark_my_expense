import { getDatabase } from '../database/database';
import { CategoryId } from '../constants/categories';

/**
 * Curated keyword map for automatic expense categorization from merchant names or SMS bodies.
 */
const CATEGORY_KEYWORDS: Partial<Record<CategoryId, string[]>> = {
    food: [
        'swiggy', 'zomato', 'ubereats', 'dominos', 'pizza', 'mcdonalds', 'kfc',
        'burger king', 'starbucks', 'cafe', 'coffee', 'chai', 'biryani',
        'restaurant', 'dining', 'bakery', 'dhaba', 'haldiram', 'barbeque', 'eatclub',
    ],
    groceries: [
        'blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'reliance fresh',
        'more supermarket', 'spencer', 'nature basket', 'jiomart', 'grocery',
        'groceries', 'supermarket', 'kirana', 'milk', 'country delight', 'bbdaily',
    ],
    transport: [
        'uber', 'ola', 'rapido', 'namma yatri', 'metro', 'irctc', 'railway',
        'redbus', 'abhibus', 'indigo', 'air india', 'vistara', 'spicejet',
        'akasa', 'makemytrip', 'goibibo', 'cleartrip', 'fastag', 'toll', 'parking',
    ],
    fuel: [
        'indianoil', 'indian oil', 'iocl', 'hpcl', 'hindustan petroleum',
        'bpcl', 'bharat petroleum', 'shell', 'nayara', 'petrol', 'diesel', 'fuel', 'cng',
    ],
    shopping: [
        'amazon', 'flipkart', 'myntra', 'ajio', 'nykaa', 'meesho', 'tatacliq',
        'croma', 'reliance digital', 'ikea', 'decathlon', 'zudio', 'westside',
        'pantaloons', 'lifestyle', 'uniqlo', 'h&m', 'zara', 'mall', 'store',
    ],
    entertainment: [
        'netflix', 'spotify', 'prime video', 'hotstar', 'disney', 'sonyliv',
        'zee5', 'jiocinema', 'youtube', 'bookmyshow', 'pvr', 'inox', 'cinema',
        'movie', 'steam', 'playstation', 'xbox', 'gaming',
    ],
    bills: [
        'airtel', 'jio', 'vodafone', 'vi ', 'bsnl', 'act fibernet', 'hathway',
        'tataplay', 'd2h', 'bescom', 'mseb', 'tata power', 'adani electricity',
        'electricity', 'water bill', 'gas bill', 'indane', 'hp gas', 'bharatgas',
        'broadband', 'recharge', 'postpaid', 'prepaid', 'utility', 'billpay',
    ],
    health: [
        'apollo', 'pharmeasy', '1mg', 'netmeds', 'medplus', 'pharmacy',
        'medical', 'hospital', 'clinic', 'doctor', 'diagnostic', 'thyrocare',
        'lal path', 'cult.fit', 'cultfit', 'gym', 'fitness', 'health', 'dental',
    ],
    education: [
        'udemy', 'coursera', 'upgrad', 'byju', 'unacademy', 'physicswallah',
        'school', 'college', 'tuition', 'university', 'exam', 'books', 'kindle',
    ],
    investment: [
        'zerodha', 'groww', 'upstox', 'angel one', 'kuvera', 'coin', 'paytm money',
        'sip', 'mutual fund', 'nps', 'ppf', 'smallcase', 'etmoney', 'indmoney',
    ],
    emi: [
        'emi', 'loan', 'bajaj finserv', 'home credit', 'kreditbee', 'navi',
        'slice', 'simpl', 'lazypay', 'repayment',
    ],
    rent: [
        'rent', 'nobroker', 'nestaway', 'stanza', 'zolo', 'landlord', 'housing',
        'maintenance', 'society',
    ],
    gadgets: [
        'apple', 'samsung', 'oneplus', 'xiaomi', 'mi store', 'boat', 'noise',
        'electronics', 'laptop', 'mobile',
    ],
    trip: [
        'oyo', 'airbnb', 'booking.com', 'agoda', 'hotel', 'resort', 'hostel',
        'zostel', 'yatra', 'easemytrip', 'holiday', 'flight',
    ],
    leisure: [
        'pub', 'bar', 'brewery', 'club', 'lounge', 'spa', 'salon',
    ],
    personal: [
        'urban company', 'urbanclap', 'barber', 'haircut', 'cosmetics', 'skincare',
    ],
    office: [
        'wework', 'coworking', 'stationery', 'print', 'xerox', 'microsoft',
        'google workspace', 'notion', 'github', 'aws', 'openai',
    ],
    kids: [
        'firstcry', 'hopscotch', 'hamleys', 'toys', 'daycare',
    ],
};

// Precompiled word-boundary regexes per category
const COMPILED_MATCHERS: Array<{ category: CategoryId; regex: RegexLike }> = Object.entries(
    CATEGORY_KEYWORDS
).map(([category, keywords]) => {
    const escaped = (keywords || []).map((kw) =>
        kw.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );
    return {
        category: category as CategoryId,
        regex: new RegExp(`(?<![a-z0-9])(?:${escaped.join('|')})(?![a-z0-9])`, 'i'),
    };
});

type RegexLike = RegExp;

/**
 * Normalize a merchant name or SMS description into a stable key for rule matching.
 */
export function normalizeMerchantKey(raw: string): string {
    if (!raw) return '';
    let cleaned = raw.toLowerCase().trim();

    // If this looks like a full SMS body, try extracting the merchant/VPA segment
    const vpaMatch = cleaned.match(/vpa\s+[^@\s]+@[^\s]+\s*\(([^)]+)\)/i)
        || cleaned.match(/(?:to|at)\s+([a-z0-9\s.&_-]{2,40}?)(?:\s+on|\s+at|\s+ref|\s+upi|\.|,|$)/i);
    if (vpaMatch?.[1]) {
        cleaned = vpaMatch[1];
    }

    // Strip UPI handles, numbers, and punctuation
    cleaned = cleaned
        .replace(/@[a-z0-9._-]+/g, ' ')
        .replace(/[^a-z\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    // Limit to first 3 meaningful words to keep key concise
    const words = cleaned.split(' ').filter((w) => w.length > 1).slice(0, 3);
    return words.join(' ');
}

/**
 * Look up a learned merchant rule in SQLite.
 */
async function findLearnedRule(merchantKey: string): Promise<string | null> {
    if (!merchantKey) return null;
    try {
        const db = await getDatabase();
        const row = await db.getFirstAsync<{ category: string }>(
            'SELECT category FROM merchant_rules WHERE merchant_key = ?',
            [merchantKey]
        );
        return row?.category || null;
    } catch (error) {
        console.error('Error querying merchant_rules:', error);
        return null;
    }
}

/**
 * Match category using keyword rules against merchant and raw SMS text.
 */
export function categorizeByKeywords(merchant: string | null, rawSms?: string): CategoryId {
    const merchantText = merchant?.trim() || '';
    if (merchantText) {
        for (const matcher of COMPILED_MATCHERS) {
            if (matcher.regex.test(merchantText)) {
                return matcher.category;
            }
        }
    }

    if (rawSms) {
        for (const matcher of COMPILED_MATCHERS) {
            if (matcher.regex.test(rawSms)) {
                return matcher.category;
            }
        }
    }

    return 'others';
}

/**
 * Categorize a transaction: learned merchant rules first, then keyword matching, then 'others'.
 */
export async function categorizeTransaction(
    merchant: string | null,
    rawSms?: string
): Promise<string> {
    const candidateKeys = [
        merchant ? normalizeMerchantKey(merchant) : '',
        rawSms ? normalizeMerchantKey(rawSms) : '',
    ].filter(Boolean);

    for (const key of candidateKeys) {
        const learned = await findLearnedRule(key);
        if (learned) {
            return learned;
        }
    }

    return categorizeByKeywords(merchant, rawSms);
}

/**
 * Save or update a learned merchant -> category rule when the user edits an expense's category.
 */
export async function learnMerchantRule(
    merchantOrDescription: string | null | undefined,
    category: string
): Promise<void> {
    if (!merchantOrDescription || !category || category === 'others') return;

    const key = normalizeMerchantKey(merchantOrDescription);
    if (!key || key.length < 2) return;

    try {
        const db = await getDatabase();
        await db.runAsync(
            `INSERT INTO merchant_rules (merchant_key, category, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(merchant_key) DO UPDATE SET
                 category = excluded.category,
                 updated_at = excluded.updated_at`,
            [key, category, new Date().toISOString()]
        );
    } catch (error) {
        console.error('Error saving merchant rule:', error);
    }
}

/**
 * Learn merchant -> category rules from existing categorized expenses in SQLite.
 * Processes expenses chronologically so the most recent categorization for a merchant wins.
 */
export async function learnRulesFromExistingExpenses(
    options?: { onlyIfEmpty?: boolean }
): Promise<number> {
    try {
        const db = await getDatabase();

        if (options?.onlyIfEmpty) {
            const countRow = await db.getFirstAsync<{ count: number }>(
                'SELECT COUNT(*) as count FROM merchant_rules'
            );
            if ((countRow?.count || 0) > 0) {
                return 0;
            }
        }

        const rows = await db.getAllAsync<{ description: string; category: string }>(
            `SELECT description, category
             FROM expenses
             WHERE category != 'others'
               AND description IS NOT NULL
               AND TRIM(description) != ''
             ORDER BY date ASC, created_at ASC`
        );

        const ruleMap = new Map<string, string>();
        for (const row of rows) {
            const key = normalizeMerchantKey(row.description);
            if (key && key.length >= 2) {
                ruleMap.set(key, row.category);
            }
        }

        if (ruleMap.size === 0) return 0;

        const now = new Date().toISOString();
        await db.withTransactionAsync(async () => {
            for (const [key, category] of ruleMap.entries()) {
                await db.runAsync(
                    `INSERT INTO merchant_rules (merchant_key, category, updated_at)
                     VALUES (?, ?, ?)
                     ON CONFLICT(merchant_key) DO UPDATE SET
                         category = excluded.category,
                         updated_at = excluded.updated_at`,
                    [key, category, now]
                );
            }
        });

        console.log(`Learned ${ruleMap.size} merchant rules from existing expenses`);
        return ruleMap.size;
    } catch (error) {
        console.error('Error learning rules from existing expenses:', error);
        return 0;
    }
}
