import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Breadcrumb from '.';

const baseProps = {
  links: [
    {
      label: 'Link 1',
      href: '/link-1',
    },
    {
      label: 'Link 2',
      href: '/link-2',
    },
    {
      label: 'Link 3',
      href: '/link-3',
    },
  ],
};

describe('<Breadcrumb />', () => {
  it('renders with just links', () => {
    render(<Breadcrumb {...baseProps} />);
    expect(screen.queryAllByRole('list').length).toBe(1);
    expect(screen.queryAllByRole('listitem').length).toBe(baseProps.links.length);
  });

  it('renders with links and active label', () => {
    const label = 'Current Page';
    render(<Breadcrumb {...baseProps} activeLabel={label} />);
    const list = screen.queryAllByRole('list');
    const listItems = screen.queryAllByRole('listitem');

    expect(list.length).toBe(1);
    expect(listItems.length).toBe(baseProps.links.length + 1);
    expect(listItems[listItems.length - 1].textContent).toBe(label);
  });

  it('renders custom spacer', () => {
    render(
      <Breadcrumb {...baseProps} spacer={<span>/</span>} />,
    );
    const listItems = screen.queryAllByRole('listitem');
    expect(listItems.length).toBe(baseProps.links.length);
    expect(screen.getAllByText('/').length).toBe(2);
  });

  it.each([
    ['default', undefined],
    ['custom', <span>/</span>],
  ])('hides %s spacers from assistive technology and keeps the list valid', (_, spacer) => {
    render(<Breadcrumb {...baseProps} activeLabel="Current Page" spacer={spacer} />);
    const listItems = screen.getAllByRole('listitem');
    const spacers = Array.from(screen.getByRole('list').children)
      .filter(child => !listItems.includes(child as HTMLElement));

    expect(spacers.length).toBe(baseProps.links.length);
    spacers.forEach(item => {
      expect(item.tagName).toBe('LI');
      expect(item).toHaveAttribute('aria-hidden', 'true');
      // Any role other than `listitem` makes the item an invalid child of the list.
      expect(item).not.toHaveAttribute('role');
    });
  });

  it('fires the passed in click handler', async () => {
    const user = userEvent.setup();
    const clickHandler = jest.fn();
    render(<Breadcrumb {...baseProps} clickHandler={clickHandler} />);

    const listItems = screen.queryAllByRole('listitem');
    const links = screen.queryAllByRole('link');
    expect(listItems.length).toBe(baseProps.links.length);

    await user.click(links[0]);
    expect(clickHandler).toHaveBeenCalled();
  });

  it('renders in mobile view', () => {
    render(<Breadcrumb {...baseProps} isMobile />);
    const list = screen.getByRole('list');
    const listItems = screen.getAllByRole('listitem');
    expect(listItems.length).toBe(1);
    expect(list.className).toContain('is-mobile');
  });

  it('renders links as custom elements', () => {
    render(<Breadcrumb {...baseProps} linkAs="div" />);
    const list = screen.getByRole('list');

    const anchors = list.querySelectorAll('a');
    expect(anchors.length).toBe(0);

    const customLinks = list.querySelectorAll('div');
    expect(customLinks.length).toBe(3);
  });

  it('passes down link props to link elements', () => {
    const linkProps = {
      label: 'Link 1',
      href: '/link-1',
      className: 'my-link',
      target: '_blank',
    };

    render(<Breadcrumb links={[linkProps]} />);

    const links = screen.getByRole('link');
    expect(links.className).toContain('my-link');
    expect(links.getAttribute('target')).toBe('_blank');
    expect(links.getAttribute('href')).toBe('/link-1');
  });

  it('renders with a custom CSS class', () => {
    render(<Breadcrumb {...baseProps} ariaLabel="Breadcrumbs" className="foobar" />);
    const nav = screen.getByLabelText('Breadcrumbs');
    expect(nav.classList).toContain('foobar');
    expect(nav.classList).toContain('pgn__breadcrumb');
    expect(nav.classList).toContain('pgn__breadcrumb-light');
  });

  it('can access data-xxxxx attributes on the links in clickHandler', async () => {
    const user = userEvent.setup();
    const clickHandler = jest.fn();
    render(
      <Breadcrumb
        ariaLabel="Location"
        links={[
          { label: 'Link1', href: '/link1', 'data-parent-index': 17 },
        ]}
        clickHandler={({ currentTarget }) => clickHandler(currentTarget.dataset.parentIndex)}
      />,
    );
    const link = screen.getByRole('link', { name: 'Link1' });
    await user.click(link);
    expect(clickHandler).toHaveBeenCalledWith('17');
  });
});
