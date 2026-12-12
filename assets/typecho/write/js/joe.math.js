/* Joe 主题 - 文章编辑器数学公式（KaTeX）支持 */
(function () {
	'use strict';

	var modal = null;
	var input = null;
	var preview = null;
	var modeSelect = null;

	function escapeHtml(str) {
		return String(str).replace(/[&<>"']/g, function (s) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s];
		});
	}

	function decodeEntities(str) {
		var textarea = document.createElement('textarea');
		textarea.innerHTML = str;
		return textarea.value;
	}

	function cleanTex(raw) {
		return decodeEntities(String(raw).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
	}

	function getEditor() {
		return window.CodeMirrorEditor || null;
	}

	function getSelection() {
		var cm = getEditor();
		if (!cm) return '';
		var sel = cm.state.selection.main;
		return cm.state.sliceDoc(sel.from, sel.to);
	}

	/* 把预览区里的 $$...$$（可跨行）渲染为 KaTeX */
	function renderBlocks(el) {
		if (!el || typeof katex === 'undefined') return;
		var html = el.innerHTML;
		if (html.indexOf('$$') === -1) return;
		var blocks = [];
		html = html.replace(/\$\$([\s\S]+?)\$\$/g, function (m, tex) {
			var latex = cleanTex(tex);
			if (!latex) return m;
			blocks.push(latex);
			return '<span class="joe-math-block" data-block-id="' + (blocks.length - 1) + '"></span>';
		});
		if (!blocks.length) return;
		el.innerHTML = html;
		var nodes = el.querySelectorAll('.joe-math-block');
		for (var i = 0; i < nodes.length; i++) {
			var latex = blocks[Number(nodes[i].getAttribute('data-block-id'))];
			if (!latex) continue;
			try {
				katex.render(latex, nodes[i], {
					displayMode: true,
					throwOnError: false,
					errorColor: '#f56c6c',
					strict: false
				});
			} catch (e) {
				nodes[i].textContent = latex;
			}
		}
	}

	/* 行内公式交给官方 auto-render */
	function renderInline(el) {
		if (!el || typeof renderMathInElement !== 'function') return;
		try {
			renderMathInElement(el, {
				delimiters: [{ left: '$', right: '$', display: false }],
				throwOnError: false,
				errorColor: '#f56c6c',
				strict: false,
				ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option']
			});
		} catch (e) {
			/* ignore */
		}
	}

	function renderInto(el) {
		renderBlocks(el);
		renderInline(el);
	}

	/* ---------------- 插入 ---------------- */
	function insertMath(latex, mode) {
		var cm = getEditor();
		if (!cm) return false;
		var sel = cm.state.selection.main;
		var from = sel.from;
		var to = sel.to;
		var text = mode === 'block' ? '\n\n$$' + latex + '$$\n\n' : '$' + latex + '$';
		cm.dispatch({
			changes: { from: from, to: to, insert: text },
			selection: { anchor: from + text.length }
		});
		cm.focus();
		return true;
	}

	/* ---------------- 弹窗 ---------------- */
	function buildModal() {
		if (modal) return modal;
		var el = document.createElement('div');
		el.className = 'joe-math-modal';
		el.innerHTML = [
			'<div class="joe-math-modal__mask"></div>',
			'<div class="joe-math-modal__box">',
			'	<div class="joe-math-modal__header">',
			'		<span class="joe-math-modal__title">插入数学公式</span>',
			'		<span class="joe-math-modal__close">×</span>',
			'	</div>',
			'	<div class="joe-math-modal__body">',
			'		<div class="joe-math-modal__row">',
			'			<label class="joe-math-modal__label">插入方式</label>',
			'			<select class="joe-math-modal__mode">',
			'				<option value="inline">行内公式 $...$</option>',
			'				<option value="block">独立公式 $$...$$</option>',
			'			</select>',
			'		</div>',
			'		<textarea class="joe-math-modal__input" spellcheck="false" placeholder="在此输入 LaTeX 代码，例如：\\frac{a}{b} = \\sqrt{c}"></textarea>',
			'		<div class="joe-math-modal__preview"></div>',
			'		<div class="joe-math-modal__tips">常用：\\frac{1}{2}　\\sum_{i=1}^{n}　\\int_a^b　\\sqrt{x}　\\alpha　\\leq　\\geq　\\times　\\cdot</div>',
			'	</div>',
			'	<div class="joe-math-modal__footer">',
			'		<button type="button" class="joe-math-modal__btn joe-math-modal__btn--cancel">取消</button>',
			'		<button type="button" class="joe-math-modal__btn joe-math-modal__btn--ok">确定插入</button>',
			'	</div>',
			'</div>'
		].join('');

		document.body.appendChild(el);

		input = el.querySelector('.joe-math-modal__input');
		preview = el.querySelector('.joe-math-modal__preview');
		modeSelect = el.querySelector('.joe-math-modal__mode');

		el.querySelector('.joe-math-modal__close').addEventListener('click', close);
		el.querySelector('.joe-math-modal__mask').addEventListener('click', close);
		el.querySelector('.joe-math-modal__btn--cancel').addEventListener('click', close);
		el.querySelector('.joe-math-modal__btn--ok').addEventListener('click', confirmInsert);
		modeSelect.addEventListener('change', renderPreview);
		input.addEventListener('input', renderPreview);
		input.addEventListener('keydown', function (e) {
			if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				confirmInsert();
			}
			if (e.key === 'Escape') {
				e.preventDefault();
				close();
			}
		});

		modal = el;
		return el;
	}

	function renderPreview() {
		if (!preview) return;
		var latex = (input.value || '').trim();
		preview.innerHTML = '';
		if (!latex) {
			preview.innerHTML = '<span class="joe-math-modal__empty">输入 LaTeX 后这里会实时预览</span>';
			return;
		}
		if (typeof katex === 'undefined') {
			preview.innerHTML = '<span class="joe-math-modal__error">KaTeX 未加载，无法预览（不影响插入）</span>';
			return;
		}
		var holder = document.createElement('span');
		preview.appendChild(holder);
		try {
			katex.render(latex, holder, {
				throwOnError: true,
				displayMode: modeSelect.value === 'block'
			});
		} catch (err) {
			preview.innerHTML = '<span class="joe-math-modal__error">' + escapeHtml(err.message) + '</span>';
		}
	}

	function open() {
		buildModal();
		input.value = getSelection() || '';
		renderPreview();
		modal.classList.add('active');
		setTimeout(function () {
			input.focus();
			input.select();
		}, 30);
	}

	function close() {
		if (modal) modal.classList.remove('active');
	}

	function confirmInsert() {
		var latex = (input.value || '').trim();
		if (!latex) {
			input.focus();
			return;
		}
		if (!insertMath(latex, modeSelect.value)) {
			alert('未找到编辑器实例，请刷新页面后重试');
			return;
		}
		close();
	}

	/* ---------------- 工具栏按钮（并入 .cm-tools 的 .cm-tools-item） ---------------- */
	var MATH_ICON = '<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="20" height="20"><path d="M180 170H844V270H430L660 512L430 754H844V854H180L440 512Z"/></svg>';

	function buildToolButton() {
		var bar = document.querySelector('.cm-tools');
		if (!bar) return false;
		if (bar.querySelector('.joe-math-tool')) return true;

		var el = document.createElement('div');
		el.className = 'cm-tools-item joe-math-tool';
		el.title = '插入数学公式';
		el.innerHTML = MATH_ICON;
		el.addEventListener('click', function (e) {
			e.preventDefault();
			e.stopPropagation();
			open();
		});

		/* 排在「代码块」后面，和原生工具栏按钮同一组 */
		var items = bar.querySelectorAll('.cm-tools-item');
		var anchor = null;
		for (var i = 0; i < items.length; i++) {
			if (items[i].getAttribute('title') === '代码块') {
				anchor = items[i];
				break;
			}
		}

		if (anchor && anchor.nextSibling) bar.insertBefore(el, anchor.nextSibling);
		else bar.appendChild(el);

		return true;
	}

	/* ---------------- 编辑器右侧预览区渲染 ---------------- */
	function watchPreview() {
		var target = document.querySelector('.cm-preview-content');
		if (!target || typeof MutationObserver === 'undefined') return;
		var timer = null;
		var observer = null;
		var run = function () {
			if (observer) observer.disconnect();
			try {
				renderInto(target);
			} catch (e) {
				/* ignore */
			}
			setTimeout(function () {
				if (observer) observer.observe(target, { childList: true, subtree: true });
			}, 300);
		};
		observer = new MutationObserver(function () {
			clearTimeout(timer);
			timer = setTimeout(run, 350);
		});
		observer.observe(target, { childList: true, subtree: true });
	}

	/* ---------------- 启动 ---------------- */
	function boot() {
		var tries = 0;
		var timer = setInterval(function () {
			tries++;
			var ok = buildToolButton();
			if (ok || tries > 40) {
				clearInterval(timer);
				if (ok) watchPreview();
			}
		}, 150);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', boot);
	} else {
		boot();
	}
})();
