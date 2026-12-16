// Lets a post refer to its own media with a relative path:
//
//   ![A screenshot](./screenshot.png)      <video src="./demo.mp4" controls />
//
// in src/content/blog/my-post.mdx means public/content/media/my-post/screenshot.png.
// A post's media folder is its file name without a leading `_` (drafts) or `yyyy-mm-dd-` date, so
// publishing a draft or moving a post to another folder doesn't break its media.
import fs from 'node:fs';
import path from 'node:path';

const BLOG = 'src/content/blog';
const MEDIA = 'content/media';

/** @param {string} file */
export const mediaFolder = (file) =>
	path.basename(file).replace(/\.mdx?$/, '').replace(/^_/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');

export default function postMedia() {
	/** @param {any} tree @param {any} file */
	return (tree, file) => {
		const root = file.cwd ?? process.cwd();
		if (!file.path || path.relative(path.join(root, BLOG), file.path).startsWith('..')) return;
		const folder = mediaFolder(file.path);

		/** @param {string} url */
		const resolve = (url) => `/${MEDIA}/${encodeURIComponent(folder)}/${url.slice(2)}`;
		/** @param {unknown} url */
		const isRelative = (url) => typeof url === 'string' && url.startsWith('./');
		// Links are only media if the file is there. `./other-post` is left alone.
		/** @param {string} url */
		const exists = (url) => {
			const name = url.slice(2).replace(/[?#].*$/, '');
			try {
				return fs.statSync(path.join(root, 'public', MEDIA, folder, decodeURIComponent(name))).isFile();
			} catch {
				return false;
			}
		};
		/** @param {string} name @param {string} url */
		const rewrite = (name, url) => (name === 'href' && !exists(url) ? url : resolve(url));

		/** @param {any} node */
		const visit = (node) => {
			if (node.type === 'image' && isRelative(node.url)) node.url = resolve(node.url);
			if ((node.type === 'link' || node.type === 'definition') && isRelative(node.url)) {
				node.url = rewrite('href', node.url);
			}
			// JSX in .mdx: <img src="./…">, <video poster="./…">, <BookmarkCard thumbnail="./…" />
			if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
				for (const attribute of node.attributes) {
					if (attribute.type === 'mdxJsxAttribute' && isRelative(attribute.value)) {
						attribute.value = rewrite(attribute.name, attribute.value);
					}
				}
			}
			// Raw HTML in .md
			if (node.type === 'html') {
				node.value = node.value.replace(
					/(\s)(src|poster|href)=(["'])(\.\/[^"']*)\3/g,
					(/** @type {string[]} */ ...[, space, name, quote, url]) =>
						`${space}${name}=${quote}${rewrite(name, url)}${quote}`,
				);
			}
			node.children?.forEach(visit);
		};
		visit(tree);
	};
}
