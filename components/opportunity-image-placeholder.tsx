import type { ReactNode } from "react";

import opportunityPlaceholderImage from "#/assets/images/opportunity-placeholder.png";
import { Image, type ImageProps } from "#/components/image.tsx";

interface OpportunityImagePlaceholderProps extends Pick<
	ImageProps,
	"className" | "fetchPriority" | "loading" | "sizes"
> {}

/**
 * What an announcement card shows for an opportunity without an image - the only kind of announcement which need not
 * have one: the "Hiring" illustration of the opportunities page's banner, filling the card's image box. The motif is in
 * the middle, so a card's crop keeps it.
 */
export function OpportunityImagePlaceholder(props: Readonly<OpportunityImagePlaceholderProps>): ReactNode {
	return <Image {...props} alt="" fill={true} src={opportunityPlaceholderImage} />;
}
