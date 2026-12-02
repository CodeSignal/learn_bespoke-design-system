/**
 * Dropdown Component
 * A customizable dropdown component matching the CodeSignal Design System
 */

let listboxIdCounter = 0;

class Dropdown {
  constructor(container, options = {}) {
    this.container = typeof container === 'string' 
      ? document.querySelector(container) 
      : container;
    
    if (!this.container) {
      throw new Error('Dropdown container not found');
    }

    // Configuration
    this.config = {
      placeholder: options.placeholder || 'Select option',
      items: options.items || [],
      // Empty string is a valid value; only null/undefined mean no selection.
      selectedValue: options.selectedValue ?? null,
      onSelect: options.onSelect || null,
      width: options.width || 'auto',
      growToFit: options.growToFit || false,
      ...options
    };

    // Selectable options in menu order, with group entries flattened out.
    this.options = Dropdown.flattenOptions(this.config.items);

    // State
    this.isOpen = false;
    this.selectedValue = this.config.selectedValue ?? null;
    /** Snapshot from capturing pointerdown — click moves focus before bubble handlers. */
    this._focusInDropdownOnPointerDown = false;

    // Initialize
    this.init();
  }

  init() {
    // Create dropdown structure
    this.container.innerHTML = '';
    this.container.className = 'dropdown-container';
    
    // Create toggle (APG select-only combobox → listbox)
    this.toggle = document.createElement('button');
    this.toggle.className = 'dropdown-toggle';
    this.toggle.setAttribute('type', 'button');
    this.toggle.setAttribute('role', 'combobox');
    this.toggle.setAttribute('aria-haspopup', 'listbox');
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.setAttribute('aria-autocomplete', 'none');

    // Toggle content
    const toggleContent = document.createElement('div');
    toggleContent.className = 'dropdown-toggle-content';
    
    listboxIdCounter += 1;
    const instanceId = listboxIdCounter;

    const toggleLabel = document.createElement('span');
    toggleLabel.className = 'dropdown-toggle-label body-small';
    toggleLabel.id = `dropdown-toggle-label-${instanceId}`;
    toggleLabel.textContent = this.getSelectedLabel() || this.config.placeholder;

    const toggleIcon = document.createElement('span');
    toggleIcon.className = 'dropdown-toggle-icon';
    toggleIcon.setAttribute('aria-hidden', 'true');
    toggleIcon.innerHTML = this.getChevronDownIcon();

    toggleContent.appendChild(toggleLabel);
    toggleContent.appendChild(toggleIcon);
    this.toggle.appendChild(toggleContent);
    // Combobox accessible name from the visible value/placeholder (D3 / 4.1.2).
    this.toggle.setAttribute('aria-labelledby', toggleLabel.id);

    // Create menu panel (listbox). Layout wrapper below is presentational so
    // options remain owned by this listbox in the accessibility tree (D3).
    this.menu = document.createElement('div');
    this.menu.className = 'dropdown-menu';
    this.menu.setAttribute('role', 'listbox');
    this.menu.id = `dropdown-listbox-${instanceId}`;
    this.toggle.setAttribute('aria-controls', this.menu.id);

    // Create menu list
    this.menuList = document.createElement('div');
    this.menuList.className = 'dropdown-menu-list';
    this.menuList.setAttribute('role', 'presentation');
    
    // Create menu items. A group entry ({ label, items }) renders its options
    // inside a labelled role="group"; DOM order always matches `this.options`.
    // A divider separates a group from whatever sits next to it.
    this.groupCount = 0;
    this.dividerCount = 0;
    let optionIndex = 0;
    let previousWasGroup = false;
    let hasEntries = false;
    this.config.items.forEach((entry) => {
      const isGroupEntry = Dropdown.isGroup(entry);
      if (isGroupEntry && entry.items.length === 0) return;
      const label = isGroupEntry && typeof entry.label === 'string' ? entry.label.trim() : '';
      // A group without a label has nothing to announce: render its options plainly.
      const rendersAsGroup = Boolean(label);

      if (hasEntries && (rendersAsGroup || previousWasGroup)) {
        this.dividerCount += 1;
        this.menuList.appendChild(this.createDivider());
      }

      let parent = this.menuList;
      if (rendersAsGroup) {
        this.groupCount += 1;
        parent = this.createGroup(label, `${this.menu.id}-group-${this.groupCount}`);
        this.menuList.appendChild(parent);
      }
      (isGroupEntry ? entry.items : [entry]).forEach((item) => {
        parent.appendChild(this.createMenuItem(item, optionIndex));
        optionIndex += 1;
      });
      previousWasGroup = rendersAsGroup;
      hasEntries = true;
    });
    // Headings stay pinned while their group scrolls; see .has-groups in dropdown.css.
    this.menuList.classList.toggle('has-groups', this.groupCount > 0);
    
    this.menu.appendChild(this.menuList);
    
    // Calculate and set menu height dynamically
    this.updateMenuHeight();
    
    // Append to container
    this.container.appendChild(this.toggle);
    this.container.appendChild(this.menu);
    
    // Set width if specified (but not if growToFit is enabled)
    if (!this.config.growToFit && this.config.width !== 'auto') {
      this.container.style.width = typeof this.config.width === 'number' 
        ? `${this.config.width}px` 
        : this.config.width;
    }
    
    // Add grow-to-fit class if enabled
    if (this.config.growToFit) {
      this.container.classList.add('grow-to-fit');
      // Set initial width to min-width
      this.container.style.width = '200px';
    }
    
    // Bind events
    this.bindEvents();
    
    // Update initial state
    this.updateToggleState();
  }

  createMenuItem(item, index) {
    // Plain element host — button is not a valid role="option" host (D3).
    const menuItem = document.createElement('div');
    menuItem.className = 'dropdown-menu-item';
    menuItem.setAttribute('role', 'option');
    menuItem.tabIndex = -1;
    menuItem.setAttribute('data-value', item.value);
    menuItem.setAttribute('data-index', index);
    // Programmatic selection state for AT (D4); checkmark stays visual-only.
    const isSelected = this.selectedValue === item.value;
    menuItem.setAttribute('aria-selected', isSelected ? 'true' : 'false');

    if (isSelected) {
      menuItem.classList.add('selected');
    }

    const itemContent = document.createElement('div');
    itemContent.className = 'dropdown-menu-item-content';
    itemContent.setAttribute('role', 'presentation');

    // Checkmark icon (only show if selected; decorative — aria-selected is the signal)
    if (isSelected) {
      const checkmark = document.createElement('span');
      checkmark.className = 'dropdown-menu-item-checkmark';
      checkmark.setAttribute('aria-hidden', 'true');
      checkmark.innerHTML = this.getCheckmarkIcon();
      itemContent.appendChild(checkmark);
    }

    // Label
    const label = document.createElement('span');
    label.className = 'dropdown-menu-item-label body-small';
    label.textContent = item.label;
    itemContent.appendChild(label);

    menuItem.appendChild(itemContent);

    // Click handler
    menuItem.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectItem(item.value);
    });

    return menuItem;
  }

  /** True for a group entry: `{ label, items: [...] }`. */
  static isGroup(entry) {
    return Boolean(entry) && Array.isArray(entry.items);
  }

  /** The selectable options of an `items` array, in order, with groups flattened. */
  static flattenOptions(items) {
    return (items || []).flatMap((entry) => (Dropdown.isGroup(entry) ? entry.items : [entry]));
  }

  /**
   * A labelled group of options (APG listbox with grouped options). The
   * heading is not an option: it takes no focus and is skipped by arrow keys.
   */
  createGroup(name, labelId) {
    const group = document.createElement('div');
    group.className = 'dropdown-menu-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', labelId);

    const label = document.createElement('div');
    label.className = 'dropdown-menu-group-label body-xxsmall';
    label.id = labelId;
    label.setAttribute('role', 'presentation');
    label.textContent = name;
    // A heading cannot take focus, so a click on it would drop focus to
    // <body> and the focusout handler would close the menu. Keep focus put.
    label.addEventListener('mousedown', (e) => e.preventDefault());

    group.appendChild(label);
    return group;
  }

  /** A thin rule between a group and its neighbour. Decorative: groups are already labelled. */
  createDivider() {
    const divider = document.createElement('div');
    divider.className = 'dropdown-menu-divider';
    divider.setAttribute('role', 'presentation');
    return divider;
  }

  getMenuItems() {
    return Array.from(this.menuList.querySelectorAll('.dropdown-menu-item'));
  }

  /** Index of the selected option, or -1 when none match. */
  getSelectedOptionIndex() {
    // Resolve from config with strict equality so numeric/`'1'` mismatches
    // match getItemByValue / selectItem (data-value is always a string).
    if (this.selectedValue == null) return -1;
    return this.options.findIndex((item) => item.value === this.selectedValue);
  }

  focusOptionAt(index) {
    const items = this.getMenuItems();
    if (!items.length) return;
    const clamped = Math.max(0, Math.min(index, items.length - 1));
    items[clamped].focus();
  }

  /** Focus selected option, or the first when nothing is selected (D2). */
  focusSelectedOrFirstOption() {
    const selected = this.getSelectedOptionIndex();
    this.focusOptionAt(selected >= 0 ? selected : 0);
  }

  /** Focus selected option, or the last when nothing is selected. */
  focusSelectedOrLastOption() {
    const items = this.getMenuItems();
    const selected = this.getSelectedOptionIndex();
    this.focusOptionAt(selected >= 0 ? selected : items.length - 1);
  }

  /** True when focus is on the toggle or inside the menu (incl. portaled). */
  focusIsInDropdown() {
    const active = document.activeElement;
    if (!active) return false;
    return this.isDropdownFocusTarget(active);
  }

  /** True when `el` is the toggle or inside the menu/container (incl. portaled). */
  isDropdownFocusTarget(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    return (
      el === this.toggle ||
      this.menu.contains(el) ||
      this.container.contains(el)
    );
  }

  bindEvents() {
    // Toggle click
    this.toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleOpen();
    });

    // Focus moves on pointerdown before the bubble-phase click. Snapshot whether
    // focus was inside the dropdown so outside-click close can restore it.
    this._onPointerDown = () => {
      this._focusInDropdownOnPointerDown = this.focusIsInDropdown();
    };
    document.addEventListener('pointerdown', this._onPointerDown, true);

    // Close on outside click
    this._onDocumentClick = (e) => {
      if (!this.isOpen) return;
      if (!this.container.contains(e.target) && !this.menu.contains(e.target)) {
        this.close(this._focusInDropdownOnPointerDown);
      }
    };
    document.addEventListener('click', this._onDocumentClick);

    // Options are tabindex=-1, so Tab leaves the widget. Close when focus moves
    // outside toggle/menu; keep open for toggle ↔ option moves (e.g. Shift+Tab).
    this._onFocusOut = (e) => {
      if (!this.isOpen) return;
      if (this.isDropdownFocusTarget(e.relatedTarget)) return;
      this.close(false);
    };
    this.toggle.addEventListener('focusout', this._onFocusOut);
    this.menu.addEventListener('focusout', this._onFocusOut);

    // Consume Escape while open even if focus left the toggle/menu (e.g. Tab
    // to a sibling control), so a parent dialog does not dismiss first.
    this._onDocumentKeydown = (e) => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      e.preventDefault();
      e.stopPropagation();
      this.close();
    };
    document.addEventListener('keydown', this._onDocumentKeydown, true);

    // Keyboard navigation on the toggle (APG listbox open keys)
    this.toggle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.toggleOpen();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!this.isOpen) {
          this.open();
        } else {
          this.focusSelectedOrFirstOption();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!this.isOpen) {
          this.isOpen = true;
          this.updateToggleState();
          this.focusSelectedOrLastOption();
        } else {
          this.focusSelectedOrLastOption();
        }
      } else if (e.key === 'Home') {
        e.preventDefault();
        if (!this.isOpen) {
          this.isOpen = true;
          this.updateToggleState();
        }
        this.focusOptionAt(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        if (!this.isOpen) {
          this.isOpen = true;
          this.updateToggleState();
        }
        this.focusOptionAt(this.getMenuItems().length - 1);
      } else if (e.key === 'Escape') {
        // Only consume Escape while open so a parent dialog can still dismiss.
        if (!this.isOpen) return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    });
    
    // Keyboard navigation for menu items
    this.menu.addEventListener('keydown', (e) => {
      const items = this.getMenuItems();
      const currentIndex = items.findIndex(item => item === document.activeElement);
      
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
        items[nextIndex]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
        items[prevIndex]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        this.focusOptionAt(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        this.focusOptionAt(items.length - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (document.activeElement.classList.contains('dropdown-menu-item')) {
          document.activeElement.click();
        }
      } else if (e.key === 'Escape') {
        // Stop bubbling so an enclosing modal does not close with the menu.
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    });
  }

  toggleOpen() {
    this.isOpen = !this.isOpen;
    this.updateToggleState();
    if (this.isOpen) {
      this.focusSelectedOrFirstOption();
    }
  }

  open() {
    this.isOpen = true;
    this.updateToggleState();
    this.focusSelectedOrFirstOption();
  }

  /**
   * @param {boolean} [restoreFocus] When provided (e.g. outside-click), use the
   *   pre-pointerdown snapshot. Otherwise read focus at close time (Escape/select).
   */
  close(restoreFocus) {
    const shouldRestore =
      restoreFocus !== undefined ? restoreFocus : this.focusIsInDropdown();
    this.isOpen = false;
    this.updateToggleState();
    // Return focus before the hidden menu drops it to <body> (D2).
    if (shouldRestore) {
      this.toggle.focus();
    }
  }

  updateMenuHeight() {
    const itemCount = this.options.length;
    const groupCount = this.groupCount || 0;
    const dividerCount = this.dividerCount || 0;
    const itemHeight = 40; // Height of each menu item
    const groupLabelHeight = 28; // Height of each group heading (.dropdown-menu-group-label)
    const dividerHeight = 9; // Height of each divider row (.dropdown-menu-divider)
    const gap = 4; // Gap between rows (items, group headings and dividers)
    const padding = 24; // Total padding (12px top + 12px bottom)
    const maxItems = 6; // Maximum items before scrolling
    const rowCount = itemCount + groupCount + dividerCount;
    
    // Calculate height: rows + (gap * (rowCount - 1)) + padding
    let calculatedHeight =
      (itemHeight * itemCount) +
      (groupLabelHeight * groupCount) +
      (dividerHeight * dividerCount) +
      (gap * Math.max(0, rowCount - 1)) +
      padding;
    
    // Cap at max height for 6 items (284px) to enable scrolling
    const maxHeight = (itemHeight * maxItems) + (gap * (maxItems - 1)) + padding;
    
    if (calculatedHeight <= maxHeight) {
      // Set exact height for 6 or fewer items
      this.menu.style.height = `${calculatedHeight}px`;
      this.menu.style.maxHeight = `${calculatedHeight}px`;
      this.menu.style.overflow = 'visible';
      this.menuList.style.overflowY = 'visible';
      this.menuList.style.maxHeight = 'none';
      this.menuList.style.height = 'auto';
    } else {
      // Set max height and enable scrolling for more than 6 items
      // The menu container constrains the height to 284px, and the list scrolls
      this.menu.style.height = `${maxHeight}px`;
      this.menu.style.maxHeight = `${maxHeight}px`;
      this.menu.style.overflow = 'hidden';
      // List should be constrained by max-height and scroll, maintaining item heights
      // Don't set explicit height, let it grow naturally but constrain with max-height
      this.menuList.style.overflowY = 'auto';
      this.menuList.style.maxHeight = `${maxHeight - padding}px`;
      this.menuList.style.height = '';
    }
  }

  updateToggleState() {
    if (this.isOpen) {
      this.container.classList.add('open');
      this.toggle.setAttribute('aria-expanded', 'true');
      this.toggle.querySelector('.dropdown-toggle-icon').innerHTML = this.getChevronUpIcon();
    } else {
      this.container.classList.remove('open');
      this.toggle.setAttribute('aria-expanded', 'false');
      this.toggle.querySelector('.dropdown-toggle-icon').innerHTML = this.getChevronDownIcon();
    }
    
    // Update toggle label
    const toggleLabel = this.toggle.querySelector('.dropdown-toggle-label');
    toggleLabel.textContent = this.getSelectedLabel() ?? this.config.placeholder;
    
    // Update toggle text color based on selection
    if (this.selectedValue != null) {
      this.toggle.classList.add('has-selection');
    } else {
      this.toggle.classList.remove('has-selection');
    }
    
    // Update width if growToFit is enabled
    if (this.config.growToFit) {
      this.updateToggleWidth();
    }
  }

  updateToggleWidth() {
    // Only measure and grow toggle if there's a selected value
    let toggleWidth = 200; // Default minimum width
    if (this.selectedValue != null) {
      const toggleLabel = this.toggle.querySelector('.dropdown-toggle-label');
      const toggleContent = this.toggle.querySelector('.dropdown-toggle-content');
      const toggleIcon = this.toggle.querySelector('.dropdown-toggle-icon');
      const originalContainerWidth = this.container.style.width;
      
      // Temporarily remove truncation to measure full width
      const originalOverflow = toggleLabel.style.overflow;
      const originalTextOverflow = toggleLabel.style.textOverflow;
      const originalWhiteSpace = toggleLabel.style.whiteSpace;
      
      // Set container and toggle to auto width temporarily for measurement
      const originalToggleWidth = this.toggle.style.width;
      this.container.style.width = 'auto';
      this.toggle.style.width = 'auto';
      toggleLabel.style.overflow = 'visible';
      toggleLabel.style.textOverflow = 'clip';
      toggleLabel.style.whiteSpace = 'nowrap';
      
      // Force a layout recalculation to get accurate measurements
      void this.container.offsetHeight;
      void this.toggle.offsetHeight;
      void toggleContent.offsetHeight;
      
      // Measure components individually to calculate total width
      const contentStyles = window.getComputedStyle(toggleContent);
      const labelStyles = window.getComputedStyle(toggleLabel);
      const iconStyles = window.getComputedStyle(toggleIcon);
      
      // Get padding and gap values
      const paddingLeft = parseFloat(contentStyles.paddingLeft) || 0;
      const paddingRight = parseFloat(contentStyles.paddingRight) || 0;
      const gap = parseFloat(contentStyles.gap) || 0;
      
      // Measure label and icon widths when unconstrained
      // Use getBoundingClientRect for more accurate measurement
      const labelRect = toggleLabel.getBoundingClientRect();
      const iconRect = toggleIcon.getBoundingClientRect();
      const labelWidth = labelRect.width;
      const iconWidth = iconRect.width;
      
      // Calculate total content width: padding-left + label + gap + icon + padding-right
      const contentWidth = paddingLeft + labelWidth + gap + iconWidth + paddingRight;
      
      // Get computed border width
      const toggleStyles = window.getComputedStyle(this.toggle);
      const borderLeft = parseFloat(toggleStyles.borderLeftWidth) || 0;
      const borderRight = parseFloat(toggleStyles.borderRightWidth) || 0;
      
      // With box-sizing: border-box, borders are included in the width
      // So toggle width = content width + borders
      // Add a buffer to account for measurement inaccuracies and ensure proper 12px padding
      const buffer = 16; // Buffer to ensure proper padding spacing (accounts for flexbox layout and measurement accuracy)
      toggleWidth = Math.max(200, contentWidth + borderLeft + borderRight + buffer);
      
      // Restore toggle width
      this.toggle.style.width = originalToggleWidth;
      
      // Restore original styles
      toggleLabel.style.overflow = originalOverflow;
      toggleLabel.style.textOverflow = originalTextOverflow;
      toggleLabel.style.whiteSpace = originalWhiteSpace;
      this.container.style.width = originalContainerWidth;
    }
    
    // Set container width based on toggle width only
    this.container.style.width = `${toggleWidth}px`;
    
    // Always measure menu items to ensure menu is wide enough
    const menuItems = this.menuList.querySelectorAll('.dropdown-menu-item');
    let maxMenuItemWidth = 0;
    
    // Temporarily show menu and set to auto width for accurate measurement
    const originalMenuDisplay = this.menu.style.display;
    const originalMenuWidth = this.menu.style.width;
    const originalMenuVisibility = this.menu.style.visibility;
    this.menu.style.display = 'block';
    this.menu.style.visibility = 'hidden';
    this.menu.style.width = 'auto';
    this.menu.style.position = 'absolute';
    this.menu.style.top = '-9999px';
    
    menuItems.forEach(item => {
      const itemContent = item.querySelector('.dropdown-menu-item-content');
      const itemLabel = item.querySelector('.dropdown-menu-item-label');
      if (itemContent && itemLabel) {
        // Temporarily remove truncation to measure full width
        const originalItemWidth = item.style.width;
        const originalLabelOverflow = itemLabel.style.overflow;
        const originalLabelTextOverflow = itemLabel.style.textOverflow;
        
        item.style.width = 'auto';
        itemLabel.style.overflow = 'visible';
        itemLabel.style.textOverflow = 'clip';
        
        const itemWidth = itemContent.scrollWidth;
        maxMenuItemWidth = Math.max(maxMenuItemWidth, itemWidth);
        
        // Restore styles
        item.style.width = originalItemWidth;
        itemLabel.style.overflow = originalLabelOverflow;
        itemLabel.style.textOverflow = originalLabelTextOverflow;
      }
    });
    
    // Group headings can be wider than every option
    this.menuList.querySelectorAll('.dropdown-menu-group-label').forEach(groupLabel => {
      maxMenuItemWidth = Math.max(maxMenuItemWidth, groupLabel.scrollWidth);
    });
    
    // Restore menu styles
    this.menu.style.display = originalMenuDisplay;
    this.menu.style.visibility = originalMenuVisibility;
    this.menu.style.width = originalMenuWidth;
    this.menu.style.top = '';
    
    // Add padding for menu (12px on each side = 24px total)
    const menuPadding = 24;
    // Menu width should be at least as wide as the container, but can be wider
    const menuWidth = Math.max(toggleWidth, maxMenuItemWidth + menuPadding);
    
    // Apply the calculated width to menu (can be wider than container)
    this.menu.style.width = `${menuWidth}px`;
  }

  selectItem(value) {
    this.selectedValue = value;
    this.close();
    
    // Update menu items (visual selected class + aria-selected for AT)
    const items = this.menuList.querySelectorAll('.dropdown-menu-item');
    items.forEach(item => {
      if (item.getAttribute('data-value') === value) {
        item.classList.add('selected');
        item.setAttribute('aria-selected', 'true');
        // Add checkmark if not present
        if (!item.querySelector('.dropdown-menu-item-checkmark')) {
          const checkmark = document.createElement('span');
          checkmark.className = 'dropdown-menu-item-checkmark';
          checkmark.setAttribute('aria-hidden', 'true');
          checkmark.innerHTML = this.getCheckmarkIcon();
          item.querySelector('.dropdown-menu-item-content').insertBefore(
            checkmark,
            item.querySelector('.dropdown-menu-item-content').firstChild
          );
        }
      } else {
        item.classList.remove('selected');
        item.setAttribute('aria-selected', 'false');
        const checkmark = item.querySelector('.dropdown-menu-item-checkmark');
        if (checkmark) {
          checkmark.remove();
        }
      }
    });
    
    // Call callback
    if (this.config.onSelect) {
      this.config.onSelect(value, this.getItemByValue(value));
    }
    
    // Update toggle state
    this.updateToggleState();
  }

  getSelectedLabel() {
    if (this.selectedValue == null) return null;
    const item = this.getItemByValue(this.selectedValue);
    return item ? item.label : null;
  }

  getItemByValue(value) {
    return this.options.find(item => item.value === value);
  }

  getValue() {
    return this.selectedValue;
  }

  setValue(value) {
    if (this.options.some(item => item.value === value)) {
      this.selectItem(value);
    }
  }

  // SVG Icons
  getChevronDownIcon() {
    return `<svg width="10" height="5" viewBox="0 0 10 5" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 0L5 5L10 0" stroke="var(--Colors-Dropdown-Icon, #68759C)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="1"/>
    </svg>`;
  }

  getChevronUpIcon() {
    return `<svg width="10" height="5" viewBox="0 0 10 5" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 5L5 0L10 5" stroke="var(--Colors-Dropdown-Icon-Active, #377DFF)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="1"/>
    </svg>`;
  }

  getCheckmarkIcon() {
    // Original path from Icon.svg: M11.6667 1L4.33333 8.33333L1 5 in 13x10 viewBox
    // Scale factor: 0.733 (to fit 10.67x7.33), positioned at (2.67, 4)
    // Transformed: (11.6667*0.733+2.67, 1*0.733+4) = (11.22, 4.73)
    //              (4.33333*0.733+2.67, 8.33333*0.733+4) = (5.85, 10.11)  
    //              (1*0.733+2.67, 5*0.733+4) = (3.40, 7.67)
    // Reversed for left-to-right checkmark: M3.40 7.67L5.85 10.11L11.22 4.73
    return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M3.4 7.67L5.85 10.11L11.22 4.73" stroke="var(--Colors-Primary-Medium, #377DFF)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="1"/>
    </svg>`;
  }

  destroy() {
    if (this._onPointerDown) {
      document.removeEventListener('pointerdown', this._onPointerDown, true);
      this._onPointerDown = null;
    }
    if (this._onDocumentClick) {
      document.removeEventListener('click', this._onDocumentClick);
      this._onDocumentClick = null;
    }
    if (this._onDocumentKeydown) {
      document.removeEventListener('keydown', this._onDocumentKeydown, true);
      this._onDocumentKeydown = null;
    }
    if (this._onFocusOut) {
      this.toggle?.removeEventListener('focusout', this._onFocusOut);
      this.menu?.removeEventListener('focusout', this._onFocusOut);
      this._onFocusOut = null;
    }
    this.container.innerHTML = '';
    this.container.className = '';
  }
}

// Export for ES6 modules
export default Dropdown;

// Also make available globally
if (typeof window !== 'undefined') {
  window.Dropdown = Dropdown;
}

