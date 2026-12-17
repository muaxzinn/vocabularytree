# Data sources and notices

This file documents bundled dictionary data separately from the application source. Each dataset retains its own terms.

## Wordset Open English Dictionary

The offline A–Z dictionary shards in `public/data/dict/` are derived from the Wordset Dictionary. Wordset's upstream repository describes its data format and history in its [README](https://github.com/wordset/wordset-dictionary/blob/master/Readme.md) and licenses Wordset material under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).

The project converts the source entries to compact JSON A–Z shards and limits the stored meanings and synonyms. These changes do not replace the source license. Distribute this derived dataset under the applicable ShareAlike terms and retain attribution and notices.

## Princeton WordNet notice

Wordset's license file includes the following Princeton WordNet 3.0 notice. It applies to the WordNet material and modifications covered by that notice:

> WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved. THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR IMPLIED. BY WAY OF EXAMPLE, BUT NOT LIMITATION, PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES OF MERCHANTABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE OF THE LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR OTHER RIGHTS. The name of Princeton University or Princeton may not be used in advertising or publicity pertaining to distribution of the software and/or database. Title to copyright in this software, database and any associated documentation shall at all times remain with Princeton University and LICENSEE agrees to preserve same.

See the full upstream [Wordset license](https://github.com/wordset/wordset-dictionary/blob/master/LICENSE) and Princeton [WordNet licensing information](https://wordnet.princeton.edu/license-and-commercial-use).

## Oxford 3000/5000 vocabulary pack

`public/data/oxford-5000-pack.json` contains Oxford 3000/5000-related vocabulary, CEFR labels, examples, pronunciation information, and Oxford Learner's Dictionaries links. The repository owner states that permission has been obtained for the Oxford-derived material included in this project. The upstream [Oxford 3000/5000 overview](https://www.oxfordlearnersdictionaries.com/about/wordlists/oxford3000-5000) describes the list; Oxford's [legal notice](https://www.oxfordlearnersdictionaries.com/legal-notice) describes its general intellectual-property terms. Permission details are retained by the repository owner and are not included in this repository.

## Curated seed content and online services

The initial learning graph in `src/data/curatedSeed.ts` labels its sources as Wiktionary, WordNet, and CEFR. Online lookups use the Free Dictionary API and Datamuse; their data and service terms remain with their respective providers.
