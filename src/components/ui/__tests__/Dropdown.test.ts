import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Dropdown } from '../Dropdown';

describe('Dropdown SSR', () => {
  it('server-renders closed Dropdown without window or document defined', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');

    const html = renderToString(
      React.createElement(Dropdown, {
        options: [
          { value: 'watching', label: 'Watching' },
          { value: 'completed', label: 'Completed' },
        ],
        value: 'watching',
        onChange: () => {},
        ariaLabel: 'Library status',
      }),
    );

    expect(html).toContain('Watching');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="listbox"');
  });
});
