<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'

const props = defineProps({
  modelValue:  { type: String,  default: '' },
  disabled:    { type: Boolean, default: false },
  placeholder: { type: String,  default: 'Tulis konten di sini...' },
})

const emit = defineEmits(['update:modelValue'])

const isExternalUpdate = ref(false)
const lastEmittedValue = ref(props.modelValue)

const normalizeHtml = (html: string) => (html ?? '').trim().replace(/\s+/g, ' ')

const editor = useEditor({
  content: props.modelValue,
  editable: !props.disabled,
  extensions: [
    StarterKit,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
  ],
  onUpdate: ({ editor }) => {
    if (isExternalUpdate.value) return
    const html = editor.getHTML()
    if (normalizeHtml(html) === normalizeHtml(lastEmittedValue.value)) return
    lastEmittedValue.value = html
    emit('update:modelValue', html)
  },
})

watch(() => props.modelValue, (val) => {
  if (!editor.value) return
  if (normalizeHtml(val) === normalizeHtml(editor.value.getHTML())) return
  if (normalizeHtml(val) === normalizeHtml(lastEmittedValue.value)) return

  isExternalUpdate.value = true
  lastEmittedValue.value = val ?? ''
  editor.value.commands.setContent(val ?? '', { emitUpdate: false })
  setTimeout(() => { isExternalUpdate.value = false }, 100)
})

watch(() => props.disabled, (val) => {
  editor.value?.setEditable(!val)
})

onBeforeUnmount(() => {
  editor.value?.destroy()
})
</script>

<template>
  <div class="rich-editor" :class="{ 'rich-editor--disabled': disabled }">

    <div v-if="editor" class="rich-editor__toolbar">
      <div class="toolbar-group">
        <button type="button" :class="{ 'is-active': editor.isActive('bold') }"      title="Bold"          @mousedown.prevent @click="editor.chain().focus().toggleBold().run()"><b>B</b></button>
        <button type="button" :class="{ 'is-active': editor.isActive('italic') }"    title="Italic"        @mousedown.prevent @click="editor.chain().focus().toggleItalic().run()"><i>I</i></button>
        <button type="button" :class="{ 'is-active': editor.isActive('underline') }" title="Underline"     @mousedown.prevent @click="editor.chain().focus().toggleUnderline().run()"><u>U</u></button>
        <button type="button" :class="{ 'is-active': editor.isActive('strike') }"    title="Strikethrough" @mousedown.prevent @click="editor.chain().focus().toggleStrike().run()"><s>S</s></button>
        <button type="button" :class="{ 'is-active': editor.isActive('highlight') }" title="Highlight"     @mousedown.prevent @click="editor.chain().focus().toggleHighlight().run()">H</button>
      </div>

      <div class="toolbar-divider" />

      <div class="toolbar-group">
        <button type="button" :class="{ 'is-active': editor.isActive('paragraph') }" title="Paragraph" @mousedown.prevent @click="editor.chain().focus().setParagraph().run()">P</button>
        <button
          v-for="level in ([1, 2, 3] as const)"
          :key="level"
          type="button"
          :class="{ 'is-active': editor.isActive('heading', { level }) }"
          :title="`Heading ${level}`"
          @mousedown.prevent
          @click="editor.chain().focus().toggleHeading({ level }).run()"
        >H{{ level }}</button>
      </div>

      <div class="toolbar-divider" />

      <div class="toolbar-group">
        <button type="button" :class="{ 'is-active': editor.isActive({ textAlign: 'left' }) }"    title="Align Left"   @mousedown.prevent @click="editor.chain().focus().setTextAlign('left').run()">≡</button>
        <button type="button" :class="{ 'is-active': editor.isActive({ textAlign: 'center' }) }"  title="Align Center" @mousedown.prevent @click="editor.chain().focus().setTextAlign('center').run()">☰</button>
        <button type="button" :class="{ 'is-active': editor.isActive({ textAlign: 'right' }) }"   title="Align Right"  @mousedown.prevent @click="editor.chain().focus().setTextAlign('right').run()">≡</button>
        <button type="button" :class="{ 'is-active': editor.isActive({ textAlign: 'justify' }) }" title="Justify"      @mousedown.prevent @click="editor.chain().focus().setTextAlign('justify').run()">☰</button>
      </div>

      <div class="toolbar-divider" />

      <div class="toolbar-group">
        <button type="button" :class="{ 'is-active': editor.isActive('bulletList') }"  title="Bullet List"  @mousedown.prevent @click="editor.chain().focus().toggleBulletList().run()">• List</button>
        <button type="button" :class="{ 'is-active': editor.isActive('orderedList') }" title="Ordered List" @mousedown.prevent @click="editor.chain().focus().toggleOrderedList().run()">1. List</button>
      </div>

      <div class="toolbar-divider" />

      <div class="toolbar-group">
        <button type="button" :class="{ 'is-active': editor.isActive('blockquote') }" title="Blockquote"    @mousedown.prevent @click="editor.chain().focus().toggleBlockquote().run()">❝</button>
        <button type="button"                                                           title="Horizontal Rule" @mousedown.prevent @click="editor.chain().focus().setHorizontalRule().run()">—</button>
        <button type="button" :class="{ 'is-active': editor.isActive('codeBlock') }"  title="Code Block"   @mousedown.prevent @click="editor.chain().focus().toggleCodeBlock().run()">&lt;/&gt;</button>
      </div>

      <div class="toolbar-divider" />

      <div class="toolbar-group">
        <button type="button" :disabled="!editor.can().undo()" title="Undo" @mousedown.prevent @click="editor.chain().focus().undo().run()">↩</button>
        <button type="button" :disabled="!editor.can().redo()" title="Redo" @mousedown.prevent @click="editor.chain().focus().redo().run()">↪</button>
      </div>
    </div>

    <EditorContent :editor="editor" class="rich-editor__content" />
  </div>
</template>

<style scoped>
.rich-editor {
  border: 1px solid var(--ui-border);
  border-radius: 8px;
  overflow: hidden;
  transition: border-color 0.2s;
}
.rich-editor:focus-within { border-color: var(--ui-primary); }
.rich-editor--disabled { opacity: 0.6; pointer-events: none; }

.rich-editor__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg-elevated);
}
.toolbar-group { display: flex; gap: 2px; }
.toolbar-divider { width: 1px; height: 24px; background: var(--ui-border); margin: 0 4px; }

.rich-editor__toolbar button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 30px;
  padding: 0 6px;
  border: none;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  color: var(--ui-text-muted);
  transition: background 0.15s, color 0.15s;
}
.rich-editor__toolbar button:hover { background: var(--ui-bg-accented); color: var(--ui-text-highlighted); }
.rich-editor__toolbar button.is-active { background: var(--ui-primary); color: white; }
.rich-editor__toolbar button:disabled { opacity: 0.4; cursor: not-allowed; }

.rich-editor__content { padding: 12px 16px; min-height: 250px; }
.rich-editor__content :deep(.tiptap) { outline: none; min-height: 220px; }
.rich-editor__content :deep(.tiptap p) { margin: 0 0 8px; }
.rich-editor__content :deep(.tiptap h1) { font-size: 1.8em; font-weight: 700; margin: 16px 0 8px; }
.rich-editor__content :deep(.tiptap h2) { font-size: 1.5em; font-weight: 600; margin: 14px 0 6px; }
.rich-editor__content :deep(.tiptap h3) { font-size: 1.2em; font-weight: 600; margin: 12px 0 4px; }
.rich-editor__content :deep(.tiptap ul),
.rich-editor__content :deep(.tiptap ol) { padding-left: 20px; margin: 8px 0; }
.rich-editor__content :deep(.tiptap ul) { list-style-type: disc; }
.rich-editor__content :deep(.tiptap ol) { list-style-type: decimal; }
.rich-editor__content :deep(.tiptap li) { margin: 4px 0; }
.rich-editor__content :deep(.tiptap blockquote) { border-left: 3px solid var(--ui-primary); padding-left: 12px; margin: 8px 0; color: var(--ui-text-muted); }
.rich-editor__content :deep(.tiptap code) { background: var(--ui-bg-accented); padding: 2px 6px; border-radius: 4px; font-family: monospace; }
.rich-editor__content :deep(.tiptap pre) { background: var(--ui-bg-accented); padding: 12px; border-radius: 8px; overflow-x: auto; }
.rich-editor__content :deep(.tiptap mark) { background: yellow; padding: 0 2px; border-radius: 2px; }
.rich-editor__content :deep(.tiptap hr) { border: none; border-top: 2px solid var(--ui-border); margin: 16px 0; }
</style>