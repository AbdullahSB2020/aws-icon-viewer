# AWS Icons Viewer

A browser for the official AWS Architecture Icons: find an icon, preview it, and take it away as a file, a snippet or part of a diagram.

## Icons

**Icon**:
One logical piece of AWS artwork, covering every size and **Variant** it ships in. A service filed under two **Categories** counts as two Icons.
_Avoid_: Asset, image, file

**Family**:
The top-level kind of **Icon**: Service, Resource, Category or Group.
_Avoid_: Type, set

**Category**:
The AWS grouping an **Icon** is filed under inside its **Family**, e.g. Compute or Analytics.
_Avoid_: Section, folder

**Variant**:
A colour treatment of an **Icon**: default, light or dark.
_Avoid_: Theme, mode

## Keeping icons

**Selection**:
The temporary set of **Icons** checked for a bulk action, such as a ZIP download or making them all **Favorites**. It is gone on reload, and checking an **Icon** does not by itself make it a **Favorite**.
_Avoid_: Picked, checked list

**Favorite**:
An **Icon** the user has marked to come back to later. It is kept in the user's browser across visits, refers to the whole **Icon** rather than one size or **Variant**, and is separate from the **Selection**.
_Avoid_: Star, bookmark, saved icon, pin

**Favorites**:
The view listing every **Favorite**, ordered and grouped like any other view of **Icons**.
_Avoid_: Starred tab, saved list
