/* Joe 主题 - 前台数学公式（KaTeX）渲染
 * 支持 $$...$$（独立公式，可跨行）与 $...$（行内公式）
 * 采用文本节点遍历，不改写原有 DOM，避免破坏代码高亮、图片懒加载等绑定
 */
(function () {
	'use strict';

	var SKIP_TAGS = { PRE: 1, CODE: 1, SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, NOSCRIPT: 1 };
	var PATTERN = /\$\$([\s\S]+?)\$\$|\$(?!\$)([^$\n]{1,600}?)\$/g;

	function allowInline() {
		return !(window.JoeMathConfig && window.JoeMathConfig.inline === false);
	}

	function shouldSkip(node) {
		var parent = node.parentNode;
		while (parent && parent.nodeType === 1) {
			if (SKIP_TAGS[parent.tagName]) return true;
			if (parent.classList && (parent.classList.contains('katex') || parent.classList.contains('katex-display'))) return true;
			parent = parent.parentNode;
		}
		return false;
	}

	/* 解析单个文本节点，返回替换后的片段；无公式返回 null */
	function parseText(text) {
		if (text.indexOf('$') === -1) return null;
		PATTERN.lastIndex = 0;
		var fragment = document.createDocumentFragment();
		var last = 0;
		var hit = false;
		var match;

		while ((match = PATTERN.exec(text)) !== null) {
			var latex = match[1] !== undefined ? match[1] : match[2];
			var display = match[1] !== undefined;
			if (!display && !allowInline()) continue;
			latex = String(latex).trim();
			if (!latex) continue;

			var span = document.createElement('span');
			try {
				katex.render(latex, span, {
					displayMode: display,
					throwOnError: false,
					errorColor: '#f56c6c',
					strict: false
				});
			} catch (e) {
				continue;
			}

			if (match.index > last) fragment.appendChild(document.createTextNode(text.slice(last, match.index)));
			if (display) span.className = 'joe-math-block';
			else span.className = 'joe-math-inline';
			fragment.appendChild(span);
			last = match.index + match[0].length;
			hit = true;
		}

		if (!hit) return null;
		if (last < text.length) fragment.appendChild(document.createTextNode(text.slice(last)));
		return fragment;
	}

	function renderOne(root) {
		if (typeof katex === 'undefined') return;
		if (root.getAttribute('data-math-done') === '1') return;

		var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
			acceptNode: function (node) {
				if (!node.nodeValue || node.nodeValue.indexOf('$') === -1) return NodeFilter.FILTER_REJECT;
				if (shouldSkip(node)) return NodeFilter.FILTER_REJECT;
				return NodeFilter.FILTER_ACCEPT;
			}
		});

		var targets = [];
		while (walker.nextNode()) targets.push(walker.currentNode);

		for (var i = 0; i < targets.length; i++) {
			var frag = parseText(targets[i].nodeValue);
			if (frag) targets[i].parentNode.replaceChild(frag, targets[i]);
		}

		root.setAttribute('data-math-done', '1');
	}

	function renderAll() {
		var list = document.querySelectorAll('.joe_detail__article');
		for (var i = 0; i < list.length; i++) renderOne(list[i]);
	}

	window.JoeMathRender = renderAll;

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', renderAll);
	} else {
		renderAll();
	}
})();
