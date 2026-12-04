/**
 * Centralized Backend Brand Identity Constants
 *
 * Strict separation of product vs. authentication/parent company identity:
 * - Main Application / Product: ZYRA (https://zyra.cloudagentra.com/)
 * - Parent Company / Authentication: CloudAgentra (https://cloudagentra.com/)
 */
export const BRAND = Object.freeze({
  PRODUCT_NAME: "ZYRA",
  PRODUCT_URL: "https://zyra.cloudagentra.com/",
  PRODUCT_DOMAIN: "zyra.cloudagentra.com",
  COMPANY_NAME: "CloudAgentra",
  COMPANY_URL: "https://cloudagentra.com/",
  COMPANY_DOMAIN: "cloudagentra.com",
  SUPPORT_EMAIL: "support@cloudagentra.com",
  PRODUCT_EMAIL_ATTRIBUTION: "ZYRA is a product by CloudAgentra.",
  AUTH_EMAIL_ATTRIBUTION: "Powered by CloudAgentra",
  COPYRIGHT_OWNER: "CloudAgentra",
});

export default BRAND;
