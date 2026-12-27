import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import { expect, it } from 'vitest';

// Keep the Next Link props (scroll is not present in the rendered HTML).
// The other article widgets and their server dependencies are unused here.
function loadPager() {
  const source = readFileSync(new URL('../src/components/ArticleResults.tsx', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {} as typeof import('../src/components/ArticleResults');
  runInNewContext(outputText, { exports, require: (name: string) => (name === 'react/jsx-runtime' ? jsx : { default: 'a' }) });
  return exports.ArticlePager;
}

it('links both directions to the start of the tag reports and keeps ordinary listings in place', () => {
  const ArticlePager = loadPager();
  const page = { count: 1, articles: [], nextCursor: '200_8' };
  const link = ({ cursor }: { cursor?: string | null }) => `?hours=24${cursor ? `&cursor=${cursor}` : ''}`;
  const pager = (anchor?: string) => {
    const { children } = ArticlePager({ page, cursor: '300_9', link, anchor }).props;
    return children.map(({ props }: { props: { href: string; scroll: boolean } }) => [props.href, props.scroll]);
  };
  expect(pager('#reports')).toEqual([
    ['?hours=24#reports', true],
    ['?hours=24&cursor=200_8#reports', true],
  ]);
  expect(pager()).toEqual([
    ['?hours=24', false],
    ['?hours=24&cursor=200_8', false],
  ]);
});
