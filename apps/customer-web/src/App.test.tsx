import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('Customer App', () => {
  it('renders customer shell', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'InsuraNex Customer' })).toBeInTheDocument();
  });
});
