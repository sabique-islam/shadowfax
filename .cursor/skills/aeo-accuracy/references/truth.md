# Product truth file

The checker compares answers to this file. It does not browse the site.

`plans[].price` is the number a buyer pays. A sentence that states a different number next to a price cue, a currency mark, or "per month" is `wrong-price`. A limit (invoice count, seats) is not a price unless the sentence prices it.

`notFeatures` are capabilities the product does not have. "Includes payroll" is `invented-feature` when payroll is on that list. "Does not include payroll" is not a finding.

`confusedWith` is a different company or product a model might merge with this one. Any appearance is `entity-confusion` at severity `review`. A person still confirms the sentence actually merged them.

`profiles` are the descriptions that already live on review sites, docs, and the homepage. Overlap below 0.2, with at least three real words on each side, is `description-drift`. The fix is to make the outdated text match the truth file, including the price and the limits, in HTML a crawler can read without running JavaScript.

`strictFeatures` is off by default. Turn it on only when the feature list is complete. Otherwise "includes onboarding" becomes a false alarm.

Do not put secrets, customer names, or unreleased prices in the file.
