export interface Campaign {
    id: string;
    userId: string; // ID of the user who created the campaign
    name: string;
    redirectUrl: string;
    targetAge: [number, number];
    targetCountry: string[];
    allAges: boolean; // Added for all ages targeting
    excludedCountries: string[];
    footerBannerUrl: string;
    popupImageUrl: string;
    budget: number;
    currency: 'IDR' | 'USD';
    duration: string;
    status: 'in_review' | 'approved' | 'live' | 'rejected' | 'ended' | 'paused' | 'pending_payment';
    impressions: number;
    createdAt: Date | string; // Allow string for initial data before parsing
    fullName?: string;
    organization?: string;
    address?: string;
    promoCode?: string;
}
