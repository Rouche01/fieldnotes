export function jsonResult(data: unknown) {
	return {
		content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
	};
}

export function errorResult(err: unknown) {
	const message = err instanceof Error ? err.message : String(err);
	return {
		content: [{ type: 'text' as const, text: message }],
		isError: true as const,
	};
}

export async function runTool(fn: () => Promise<unknown>) {
	try {
		return jsonResult(await fn());
	} catch (err) {
		return errorResult(err);
	}
}
