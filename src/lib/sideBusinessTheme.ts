export interface SideBusinessIdentity {
  businessName: string;
  logoUrl: string;
}

const STORAGE_KEY = 'ff_side_business_identity_v1';

export const DEFAULT_SIDE_BUSINESS_IDENTITY: SideBusinessIdentity = {
  businessName: 'FlipFold Kafe & Ritel',
  logoUrl: '',
};

export function loadSideBusinessIdentity(): SideBusinessIdentity {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SideBusinessIdentity>;
      return {
        businessName:
          typeof parsed.businessName === 'string' && parsed.businessName.trim()
            ? parsed.businessName.trim()
            : DEFAULT_SIDE_BUSINESS_IDENTITY.businessName,
        logoUrl: typeof parsed.logoUrl === 'string' ? parsed.logoUrl : '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_SIDE_BUSINESS_IDENTITY };
}

export function saveSideBusinessIdentity(next: SideBusinessIdentity): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}
