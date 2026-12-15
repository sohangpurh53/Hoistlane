import {
	type Cell,
	type Column,
	type ColumnDef,
	flexRender,
	getCoreRowModel,
	type Table as TanstackTable,
	useReactTable,
} from "@tanstack/react-table";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";

/**
 * Column `meta` keys read by ResponsiveTable. TanStack's ColumnMeta is left
 * un-augmented on purpose because other tables already put their own shapes there.
 */
export interface ResponsiveColumnMeta {
	className?: string;
	/** Lower numbers show first on phone cards; columns without a priority are hidden there. */
	priority?: number;
	/** Label shown next to the value on phone cards. Defaults to a string header or the column id. */
	cardLabel?: string;
	/** Renders this column as the card title on phones. Defaults to the first column. */
	cardTitle?: boolean;
	/** Renders this column in the card's top-right corner on phones. Defaults to the "actions" column. */
	cardAction?: boolean;
}

const MAX_CARD_FIELDS = 3;

function metaOf<TData>(column: Column<TData, unknown>): ResponsiveColumnMeta {
	return (column.columnDef.meta ?? {}) as ResponsiveColumnMeta;
}

function labelOf<TData>(column: Column<TData, unknown>): string {
	const meta = metaOf(column);
	if (meta.cardLabel) return meta.cardLabel;
	const header = column.columnDef.header;
	return typeof header === "string" ? header : column.id;
}

function renderCell<TData>(cell: Cell<TData, unknown>) {
	return flexRender(cell.column.columnDef.cell, cell.getContext());
}

interface Props<TData> {
	table: TanstackTable<TData>;
	emptyMessage?: React.ReactNode;
	className?: string;
}

/** Renders a TanStack table as a table on md+ and as stacked cards on phones. */
export function ResponsiveTable<TData>({
	table,
	emptyMessage = "No results.",
	className,
}: Props<TData>) {
	const rows = table.getRowModel().rows;
	const columns = table.getVisibleLeafColumns();
	const titleColumn =
		columns.find((column) => metaOf(column).cardTitle) ?? columns[0];
	const actionColumn =
		columns.find((column) => metaOf(column).cardAction) ??
		columns.find((column) => column.id === "actions");
	const cardColumns = columns
		.filter(
			(column) =>
				column !== titleColumn &&
				column !== actionColumn &&
				metaOf(column).priority !== undefined,
		)
		.sort((a, b) => (metaOf(a).priority ?? 0) - (metaOf(b).priority ?? 0))
		.slice(0, MAX_CARD_FIELDS);

	return (
		<div className={className}>
			<div className="hidden rounded-md border md:block">
				<Table>
					<TableHeader>
						{table.getHeaderGroups().map((headerGroup) => (
							<TableRow key={headerGroup.id}>
								{headerGroup.headers.map((header) => (
									<TableHead
										key={header.id}
										className={metaOf(header.column).className}
									>
										{header.isPlaceholder
											? null
											: flexRender(
													header.column.columnDef.header,
													header.getContext(),
												)}
									</TableHead>
								))}
							</TableRow>
						))}
					</TableHeader>
					<TableBody>
						{rows.length ? (
							rows.map((row) => (
								<TableRow
									key={row.id}
									data-state={row.getIsSelected() && "selected"}
								>
									{row.getVisibleCells().map((cell) => (
										<TableCell
											key={cell.id}
											className={metaOf(cell.column).className}
										>
											{renderCell(cell)}
										</TableCell>
									))}
								</TableRow>
							))
						) : (
							<TableRow>
								<TableCell
									colSpan={columns.length}
									className="h-24 text-center text-muted-foreground"
								>
									{emptyMessage}
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
			</div>

			<ul className="flex flex-col gap-2 md:hidden">
				{rows.length ? (
					rows.map((row) => {
						const cells = row.getVisibleCells();
						const cellFor = (column?: Column<TData, unknown>) =>
							column ? cells.find((c) => c.column.id === column.id) : undefined;
						const titleCell = cellFor(titleColumn);
						const actionCell = cellFor(actionColumn);

						return (
							<li
								key={row.id}
								data-state={row.getIsSelected() && "selected"}
								className="flex flex-col gap-2 rounded-lg border bg-background p-3 data-[state=selected]:bg-muted"
							>
								<div className="flex items-start justify-between gap-2">
									<div className="min-w-0 flex-1 text-sm font-medium break-words">
										{titleCell && renderCell(titleCell)}
									</div>
									{actionCell && (
										<div className="shrink-0">{renderCell(actionCell)}</div>
									)}
								</div>
								{cardColumns.length > 0 && (
									<dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
										{cardColumns.map((column) => {
											const cell = cellFor(column);
											if (!cell) return null;
											return (
												<div key={column.id} className="contents">
													<dt className="text-muted-foreground">
														{labelOf(column)}
													</dt>
													<dd className="min-w-0 break-words">
														{renderCell(cell)}
													</dd>
												</div>
											);
										})}
									</dl>
								)}
							</li>
						);
					})
				) : (
					<li className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
						{emptyMessage}
					</li>
				)}
			</ul>
		</div>
	);
}

export interface SimpleColumn<TData> {
	id: string;
	header: string;
	cell: (row: TData) => React.ReactNode;
	meta?: ResponsiveColumnMeta;
}

/** ResponsiveTable for plain arrays, for lists that don't need sorting or paging. */
export function SimpleResponsiveTable<TData>({
	rows,
	columns,
	getRowId,
	emptyMessage,
	className,
}: {
	rows: TData[];
	columns: SimpleColumn<TData>[];
	getRowId: (row: TData, index: number) => string;
	emptyMessage?: React.ReactNode;
	className?: string;
}) {
	const table = useReactTable({
		data: rows,
		columns: columns.map(
			(column): ColumnDef<TData> => ({
				id: column.id,
				header: column.header,
				cell: ({ row }) => column.cell(row.original),
				meta: column.meta,
			}),
		),
		getCoreRowModel: getCoreRowModel(),
		getRowId,
	});
	return (
		<ResponsiveTable
			table={table}
			emptyMessage={emptyMessage}
			className={className}
		/>
	);
}
