// Mermaid 13 renders SVG in Node. Store it in the article so diagrams work without client JS.
import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  theme: 'neutral',
  themeVariables: { fontSize: '16px' },
});

export default function diagrams() {
  return async (tree, file) => {
    const en = /[/\\]en[/\\]/.test(file.path || '');
    let count = 0;
    async function visit(node) {
      for (const [i, child] of (node.children ?? []).entries()) {
        const code = child.tagName === 'pre' && child.children?.[0];
        if (!code || !code.properties?.className?.includes('language-mermaid')) {
          if (child.children) await visit(child);
          continue;
        }
        const source = code.children[0].value;
        const { svg } = await mermaid.render('diagram-' + ++count, source);
        const label = en ? 'Diagram' : '图表';
        const toggle = en ? 'View diagram source' : '查看图表源码';
        node.children[i] = {
          type:'element', tagName:'div', properties:{className:['reader-mermaid']},
          children:[
            {type:'element',tagName:'div',properties:{
              className:['reader-mermaid-canvas'], role:'region', ariaLabel:label, tabIndex:0
            },children:[{type:'raw',value:svg}]},
            {type:'element',tagName:'details',properties:{className:['reader-mermaid-source']},
              children:[{type:'element',tagName:'summary',properties:{},children:[{type:'text',value:toggle}]},child]}
          ]
        };
      }
    }
    await visit(tree);
  };
}
