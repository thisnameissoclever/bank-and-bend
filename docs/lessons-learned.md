# Lessons learned

## New access records need the complete spot shape

An inactive Big Eddy draft omitted the walk object and supplied two current categories. The map still reads walk data when filtering inactive spots, and the current filter expects one category for the casting position. Keep the walk object with a null duration when the route is uncertain. Use an empty current category list when evidence cannot establish the primary current at an inactive spot. Run the model, access navigation and public research tests before publishing a new record.
