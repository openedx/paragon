import React from 'react';
import { render, screen } from '@testing-library/react';

import FormLabel from '../FormLabel';

describe('FormLabel', () => {
  it('renders as a block label by default, without the inline modifier class', () => {
    render(<FormLabel>My Field</FormLabel>);
    const labelNode = screen.getByText('My Field');
    expect(labelNode).toHaveClass('pgn__form-label');
    expect(labelNode).not.toHaveClass('pgn__form-label-inline');
  });

  it('renders with the inline modifier class when isInline is set', () => {
    render(<FormLabel isInline>My Field</FormLabel>);
    const labelNode = screen.getByText('My Field');
    expect(labelNode).toHaveClass('pgn__form-label');
    expect(labelNode).toHaveClass('pgn__form-label-inline');
  });
});
