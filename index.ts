const foo = {
	fn: () => 'hello' as const,
	prop: { a: 1 },
};

declare function bar(): void;

foo.
bar();
