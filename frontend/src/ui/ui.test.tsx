import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import {
  ConfirmDialog,
  FormField,
  Input,
  OrderStatusBadge,
  Pagination,
  Price,
  ProductImage,
  QuantityStepper,
  SegmentedControl,
  ToastProvider,
  useToast,
} from './index';

const nbsp = (s: string | null) => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');

const render = (ui: ReactElement) => rtlRender(ui, { wrapper: I18nProvider });

describe('ui components', () => {
  it('ProductImage shows a category placeholder and falls back when the image fails', () => {
    const { rerender } = render(<ProductImage alt="Смартфон Nova X1" categorySlug="smartphones" />);
    expect(screen.getByRole('img', { name: 'Смартфон Nova X1' }).tagName).toBe('SPAN');

    rerender(<ProductImage alt="Смартфон Nova X1" categorySlug="smartphones" src="/broken.png" />);
    const img = screen.getByRole('img', { name: 'Смартфон Nova X1' });
    expect(img.tagName).toBe('IMG');
    expect(img).toHaveAttribute('loading', 'lazy');
    fireEvent.error(img);
    expect(screen.getByRole('img', { name: 'Смартфон Nova X1' }).tagName).toBe('SPAN');
  });

  it('FormField wires label, hint and error to the control', () => {
    render(
      <FormField label="Email" hint="Мы не отправляем писем" error="Введите корректный email." required>
        <Input type="email" />
      </FormField>,
    );
    const input = screen.getByLabelText(/Email/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('Мы не отправляем писем Введите корректный email.');
  });

  it('Price formats rubles and OrderStatusBadge shows Russian labels', () => {
    render(
      <>
        <Price value="24990.00" />
        <OrderStatusBadge status="pending" />
      </>,
    );
    expect(nbsp(screen.getByText(/990/).textContent)).toBe('24 990 ₽');
    expect(screen.getByText('Ожидает оплаты')).toBeInTheDocument();
  });

  it('Pagination marks the current page and reports changes', async () => {
    const onChange = vi.fn();
    render(<Pagination page={1} pageCount={3} onPageChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Страница 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Предыдущая страница' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Страница 2' }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('QuantityStepper respects min/max and commits typed values', async () => {
    function Harness() {
      const [value, setValue] = useState(1);
      return <QuantityStepper value={value} onChange={setValue} max={3} />;
    }
    render(<Harness />);
    const user = userEvent.setup();
    expect(screen.getByRole('button', { name: 'Уменьшить количество' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Увеличить количество' }));
    await user.click(screen.getByRole('button', { name: 'Увеличить количество' }));
    expect(screen.getByRole('spinbutton', { name: 'Количество' })).toHaveValue(3);
    expect(screen.getByRole('button', { name: 'Увеличить количество' })).toBeDisabled();
    const input = screen.getByRole('spinbutton', { name: 'Количество' });
    await user.clear(input);
    await user.type(input, '50{Enter}');
    expect(input).toHaveValue(3);
  });

  it('SegmentedControl supports arrow keys', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Статус"
        value="all"
        onChange={onChange}
        options={[
          { value: 'all', label: 'Все' },
          { value: 'pending', label: 'Ожидают' },
        ]}
      />,
    );
    screen.getByRole('radio', { name: 'Все' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith('pending');
  });

  it('ConfirmDialog traps focus, focuses Cancel for danger and closes on Escape', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open tone="danger" title="Удалить товар?" message="Действие необратимо." onCancel={onCancel} onConfirm={onConfirm} />,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Удалить товар?' });
    expect(dialog).toHaveAccessibleDescription('Действие необратимо.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Отмена' })).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Подтвердить' }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('Toasts are announced in live regions and can be dismissed', async () => {
    function Trigger() {
      const toast = useToast();
      return (
        <>
          <button onClick={() => toast.success('Товар добавлен в корзину')}>ok</button>
          <button onClick={() => toast.error('Ошибка сети')}>fail</button>
        </>
      );
    }
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByText('ok'));
    await user.click(screen.getByText('fail'));
    const success = screen.getByText('Товар добавлен в корзину');
    expect(success.closest('[aria-live]')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Ошибка сети').closest('[aria-live]')).toHaveAttribute('aria-live', 'assertive');
    await user.click(screen.getAllByRole('button', { name: 'Закрыть уведомление' })[0]);
    expect(screen.queryByText('Ошибка сети')).not.toBeInTheDocument();
  });
});
