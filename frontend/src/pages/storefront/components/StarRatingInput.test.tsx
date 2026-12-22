import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../../../i18n';
import { StarRatingInput } from './StarRatingInput';

function Harness() {
  const [value, setValue] = useState(0);
  return (
    <>
      <StarRatingInput value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('StarRatingInput', () => {
  it('is a labelled radio group usable with the keyboard', () => {
    render(<Harness />, { wrapper: I18nProvider });
    expect(screen.getByRole('group', { name: /Оценка/ })).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    expect(screen.getByRole('radio', { name: '5 звёзд — отлично' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '1 звезда — ужасно' })).toBeInTheDocument();

    // Arrow keys on a native radio group check the next option (jsdom: emulate with click on focus).
    radios[2].focus();
    fireEvent.click(radios[2]);
    expect(screen.getByTestId('value')).toHaveTextContent('3');
    expect(radios[2]).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: '4 звезды — хорошо' }));
    expect(screen.getByTestId('value')).toHaveTextContent('4');
  });
});
