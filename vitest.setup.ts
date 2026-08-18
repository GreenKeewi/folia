import "@testing-library/jest-dom/vitest";

process.env.NEXT_PUBLIC_SITE_URL ??= "http://localhost";

// jsdom does not implement scrollIntoView; the record screen follows the
// transcript tail with it during live recording.
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
