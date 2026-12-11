import React from "react";
import { BRAND } from "../../constants/branding.js";

/**
 * Shared UI Component: BrandLoader
 * Layer: shared/components/ui/
 * Responsibility: Single source for every route/page loading state. Renders the
 * authored CloudAgentra loader SVG as-is; its own SMIL timeline drives the
 * animation, so no CSS animation is applied here.
 */
export const BrandLoader = ({ className = "w-16 h-16 sm:w-20 sm:h-20" }) => (
  <img
    src={BRAND.PRODUCT_LOGO_LOADING}
    alt=""
    aria-hidden="true"
    draggable={false}
    className={`${className} object-contain select-none`}
  />
);

export default BrandLoader;
