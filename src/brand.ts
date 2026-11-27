import logo from './assets/logo-unify.svg?raw';

/** The Unify wordmark as inline SVG, drawn in `color` (the CSS colour by default). */
export const logoSvg = (color = 'currentColor') => logo.replaceAll('#00234C', color);
