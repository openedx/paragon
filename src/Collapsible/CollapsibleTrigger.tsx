import React, { useContext, useCallback, useRef } from 'react';

import { CollapsibleContext } from './CollapsibleAdvanced';

export interface CollapsibleTriggerProps extends React.ComponentPropsWithoutRef<'div'> {
  /** Specifies contents of the component. */
  children?: React.ReactNode;
  /** Specifies base element. */
  tag?: string | React.ElementType;
  /** Specifies whether toggling `Collapsible's` state will always trigger only open action. */
  openOnly?: boolean;
  /** Specifies whether toggling `Collapsible's` state will always trigger only close action. */
  closeOnly?: boolean;
  /** Callback fired when element gets clicked. */
  onClick?: (e: React.MouseEvent) => void;
  /** Callback fired when a key is pressed. */
  onKeyDown?: (e: React.KeyboardEvent) => void;
  /** Callback fired when a key is released. */
  onKeyUp?: (e: React.KeyboardEvent) => void;
}

function CollapsibleTrigger({
  tag = 'div', children, openOnly = false, closeOnly = false, onClick, onKeyDown, onKeyUp, ...props
}: CollapsibleTriggerProps) {
  const context = useContext(CollapsibleContext);
  const {
    isOpen, open, close, toggle,
  } = context || {
    isOpen: false, open: () => {}, close: () => {}, toggle: () => {},
  };

  const isSpaceKeyDownRef = useRef(false);

  const handleToggle = useCallback(() => {
    if (openOnly) {
      open();
    } else if (closeOnly) {
      close();
    } else {
      toggle();
    }
  }, [openOnly, open, closeOnly, close, toggle]);

  const handleClick = useCallback((e: React.MouseEvent) => {
    if (onClick) {
      onClick(e);
    }
    handleToggle();
  }, [onClick, handleToggle]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (onKeyDown) {
      onKeyDown(e);
    }
    if (e.key === ' ' || e.key === 'Spacebar') {
      // Prevent scrolling; Space activates on keyup, matching native button behavior.
      e.preventDefault();
      isSpaceKeyDownRef.current = true;
    } else if (e.key === 'Enter') {
      handleToggle();
    }
  }, [onKeyDown, handleToggle]);

  const handleKeyUp = useCallback((e: React.KeyboardEvent) => {
    if (onKeyUp) {
      onKeyUp(e);
    }
    if ((e.key === ' ' || e.key === 'Spacebar') && isSpaceKeyDownRef.current) {
      e.preventDefault();
      isSpaceKeyDownRef.current = false;
      handleToggle();
    }
  }, [onKeyUp, handleToggle]);

  return React.createElement(
    tag,
    {
      ...props,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      role: 'button',
      tabIndex: 0,
      'aria-expanded': isOpen,
    },
    children,
  );
}

export default CollapsibleTrigger;
