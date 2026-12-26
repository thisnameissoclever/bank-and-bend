import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const lib=resolve(root,'lib');
const manifest=JSON.parse(readFileSync(resolve(lib,'package.json'),'utf8')) as {exports:Record<string,string>};
const names=['model','seasonality','stocking','notification-decisions','notification-snapshot','stocking-display','stocking-view','travel','route-loader','share-links','availability','score-definitions','scoring-schema','favorites','comments','comment-policy','comment-import','photo-sanitize','preferences','corpus-date','catalog','mobile-release'];
const allowed=new Set([...names.map(name=>resolve(lib,`${name}.ts`)),resolve(lib,'catalog-validation.ts')]);

function importsFrom(source:string,filename:string):string[]{
 const tree=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 const imports:string[]=[];
 function visit(node:ts.Node){
  if(ts.isImportDeclaration(node)||ts.isExportDeclaration(node)){
   if(node.moduleSpecifier){assert.ok(ts.isStringLiteral(node.moduleSpecifier),`${filename}: nonliteral import`);imports.push(node.moduleSpecifier.text);}
  }
  if(ts.isImportEqualsDeclaration(node)||ts.isImportTypeNode(node))assert.fail(`${filename}: unsupported import form`);
  if(ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text==='Function')assert.fail('Dynamic code is forbidden');
  if(ts.isCallExpression(node)){
   if(node.expression.kind===ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression)&&['require','fetch','eval'].includes(node.expression.text)))assert.fail(`${filename}: dynamic or environment access`);
  }
  if((ts.isPropertyAccessExpression(node)||ts.isElementAccessExpression(node)) && ts.isIdentifier(node.expression) && ['globalThis','window','document','navigator','localStorage','sessionStorage','process','module'].includes(node.expression.text))assert.fail(`${filename}: environment access`);
  ts.forEachChild(node,visit);
 }
 visit(tree);return imports;
}

test('package exports only the shared modules and loads every entry',async()=>{
 assert.deepEqual(Object.keys(manifest.exports).sort(),names.map(name=>`./${name}`).sort());
 for(const name of names){assert.equal(manifest.exports[`./${name}`],`./${name}.ts`);await import(`@bank-and-bend/core/${name}`);}
 const require=createRequire(import.meta.url);
 assert.throws(()=>require.resolve('@bank-and-bend/core/database'),{code:'ERR_PACKAGE_PATH_NOT_EXPORTED'});
});

test('shared modules transitively import only allowed local files and zod',()=>{
 const pending=[...allowed], seen=new Set<string>();
 while(pending.length){
  const file=pending.pop()!;if(seen.has(file))continue;seen.add(file);
  for(const specifier of importsFrom(readFileSync(file,'utf8'),file)){
   if(specifier==='zod')continue;
   assert.ok(specifier.startsWith('./'),`${file}: forbidden import ${specifier}`);
   const target=resolve(dirname(file),specifier.endsWith('.ts')?specifier:`${specifier}.ts`);
   assert.ok(allowed.has(target),`${file}: forbidden local module ${specifier}`);
   pending.push(target);
  }
 }
});

test('import inspection rejects dynamic imports and environment access',()=>{
 for(const source of ["import('node:fs')", "require('next')", 'globalThis.fetch("/")', 'window.location', 'fetch("/")'])assert.throws(()=>importsFrom(source,'fixture.ts'));
});
