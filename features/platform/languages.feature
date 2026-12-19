Feature: Languages
  As a participant, I want Qrew and its apps in my language, so that I
  understand them (G8).

  Traces: US-12, IN-16.

  @SC-32
  Scenario Outline: The language follows the browser
    Given Ana's browser language is <browser language>
    When Ana opens Qrew
    Then the shell and the apps are shown in <shown language>

    Examples:
      | browser language | shown language |
      | English          | English        |
      | French           | French         |
      | German           | English        |

  @SC-33
  Scenario: A participant changes the language
    Given Ana's browser language is English
    When Ana chooses French
    Then the shell and the apps are shown in French

  @SC-34
  Scenario: Participants of one session each use their own language
    Given Ana uses Qrew in French and Ben uses it in English
    When Ben joins Ana's session
    Then Ana's device shows the app in French
    And Ben's device shows the app in English
