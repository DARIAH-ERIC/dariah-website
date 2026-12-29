/**
 * Kept apart from the collections, so the search params of client components can use them without adding the search
 * client to the browser bundle.
 */

export const resourceTypes = ["publication", "service", "software", "training-material", "workflow"] as const;
export type ResourceType = (typeof resourceTypes)[number];

export const websiteEntityTypes = [
	"country",
	"document-or-policy",
	"event",
	"funding-call",
	"governance-body",
	"impact-case-study",
	"institution",
	"national-consortium",
	"news-item",
	"opportunity",
	"page",
	"person",
	"project",
	"spotlight-article",
	"working-group",
] as const;

export const websiteDocumentTypes = [...websiteEntityTypes, ...resourceTypes] as const;
export type WebsiteDocumentType = (typeof websiteDocumentTypes)[number];
