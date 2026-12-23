// Stitch 시안 5화면의 tailwind.config를 그대로 옮긴 것이다(docs/design/screens/*.html, 화면마다 값이 같다).
import containerQueries from '@tailwindcss/container-queries'
import forms from '@tailwindcss/forms'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const sans = ['Pretendard', 'Inter', 'sans-serif']

export default {
  content: [path.join(root, 'renderer/*.html'), path.join(root, 'renderer/src/**/*.jsx')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'secondary-fixed': '#cce9d8',
        'surface-variant': '#e0e3e1',
        'on-tertiary': '#ffffff',
        'on-tertiary-fixed-variant': '#8b190b',
        'on-primary-fixed-variant': '#005139',
        tertiary: '#8c190c',
        error: '#ba1a1a',
        'on-secondary': '#ffffff',
        'secondary-fixed-dim': '#b0cdbd',
        'on-error': '#ffffff',
        'surface-tint': '#1e6b4f',
        'on-tertiary-container': '#ffcec6',
        'surface-dim': '#d7dbd9',
        'primary-fixed': '#a8f2ce',
        'outline-variant': '#bfc9c1',
        'on-error-container': '#93000a',
        'on-surface-variant': '#3f4943',
        'on-primary-container': '#9fe9c5',
        'on-surface': '#181c1b',
        primary: '#005239',
        'on-secondary-fixed-variant': '#324c40',
        'inverse-on-surface': '#eef1ef',
        'surface-container-highest': '#e0e3e1',
        'surface-container': '#ebefed',
        'tertiary-fixed': '#ffdad4',
        'inverse-surface': '#2d3130',
        'on-primary-fixed': '#002115',
        'inverse-primary': '#8cd5b3',
        outline: '#6f7973',
        surface: '#f7faf8',
        'surface-container-high': '#e6e9e7',
        'surface-bright': '#f7faf8',
        'on-primary': '#ffffff',
        'on-secondary-container': '#4e685b',
        'secondary-container': '#c9e7d5',
        'error-container': '#ffdad6',
        'tertiary-fixed-dim': '#ffb4a7',
        'primary-container': '#1f6b4f',
        'on-tertiary-fixed': '#400200',
        'on-secondary-fixed': '#052016',
        'surface-container-low': '#f1f4f2',
        secondary: '#496457',
        'surface-container-lowest': '#ffffff',
        'primary-fixed-dim': '#8cd5b3',
        background: '#f7faf8',
        'tertiary-container': '#ae3221',
        'on-background': '#181c1b',
      },
      borderRadius: { DEFAULT: '0.25rem', lg: '0.5rem', xl: '0.75rem', full: '9999px' },
      spacing: {
        'space-xs': '0.25rem',
        'space-sm': '0.5rem',
        'space-md': '1rem',
        'space-lg': '1.5rem',
        'space-xl': '2rem',
        margin: '1.5rem',
        gutter: '1rem',
      },
      fontFamily: { 'body-md': sans, 'body-sm': sans, 'headline-lg': ['"Gowun Batang"', 'serif'] },
      fontSize: {
        'body-sm': ['13px', { lineHeight: '20px', fontWeight: '400' }],
        'body-md': ['16px', { lineHeight: '26px', fontWeight: '400' }],
        'headline-lg': ['24px', { lineHeight: '32px', fontWeight: '400' }],
      },
    },
  },
  plugins: [forms, containerQueries],
}
