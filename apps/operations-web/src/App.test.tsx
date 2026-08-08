import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('Operations App', () => {
  it('renders operations shell', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'InsuraNex Operations' })).toBeInTheDocument();
  });
});
