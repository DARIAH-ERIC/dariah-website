import { useFormatter } from "next-intl";
import type { ReactNode } from "react";

import type { Href } from "#/lib/navigation/href.ts";
import { Link } from "#/lib/navigation/link.tsx";

export type UsageTableCell = string | { label: string; href: Href };

interface UsageTableProps {
	/** The table's name: shown as its caption, or - with `labelledBy` - the id of a heading which names it already. */
	caption: string | { labelledBy: string };
	/** The last is the count's, aligned to the end. */
	columns: ReadonlyArray<string>;
	empty: string;
	rows: ReadonlyArray<{ key: string; cells: ReadonlyArray<UsageTableCell>; value: number }>;
}

/** A ranked list, as a table, or a note saying there is nothing to list yet. */
export function UsageTable(props: Readonly<UsageTableProps>): ReactNode {
	const { caption, columns, empty, rows } = props;

	const format = useFormatter();

	return (
		<div className="overflow-x-auto">
			<table
				aria-labelledby={typeof caption === "string" ? undefined : caption.labelledBy}
				className="text-start inline-full"
			>
				{typeof caption === "string" ? <caption className="pbe-3 text-start font-bold">{caption}</caption> : null}
				<thead>
					<tr className="border-be-2 border-stroke-strong">
						{columns.map((column, index) => (
							<th
								key={column}
								className={index === columns.length - 1 ? "py-3 ps-6 text-end" : "py-3 pe-6 text-start"}
								scope="col"
							>
								{column}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.length > 0 ? (
						rows.map((row) => (
							<tr key={row.key} className="border-be border-stroke-weak">
								{row.cells.map((cell, index) => (
									<td key={columns[index]} className="py-3 pe-6 text-start wrap-anywhere">
										{typeof cell === "string" ? (
											cell
										) : (
											<Link className="text-text-accent focus-visible-outline hover:underline" href={cell.href}>
												{cell.label}
											</Link>
										)}
									</td>
								))}
								<td className="py-3 ps-6 text-end tabular-nums">{format.number(row.value)}</td>
							</tr>
						))
					) : (
						<tr>
							<td className="py-3 text-text-weak" colSpan={columns.length}>
								{empty}
							</td>
						</tr>
					)}
				</tbody>
			</table>
		</div>
	);
}
