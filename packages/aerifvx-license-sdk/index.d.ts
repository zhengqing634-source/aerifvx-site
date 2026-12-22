export interface AeRifvXLicense {
  id: string;
  product_id: string;
  game?: string;
  expires_at: string;
}

export interface LicenseValidationResult {
  valid: boolean;
  code: string;
  message: string;
  license?: AeRifvXLicense;
}

export interface ValidateProductLicenseOptions {
  productId: string;
  /** Obtain from the customer's purchase receipt; do not hard-code or log it. */
  licenseKey: string;
  /** Defaults to the official AeRifvX activation-gateway endpoint. */
  endpoint?: string;
  /** Primarily for tests or controlled environments. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Fail-closed online verification. Network errors and timeouts always return valid:false. */
export function validateProductLicense(options: ValidateProductLicenseOptions): Promise<LicenseValidationResult>;
export const DEFAULT_ENDPOINT: string;
